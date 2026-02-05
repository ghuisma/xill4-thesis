import { v4 as uuidv4 } from "uuid";
import { Xill4Flow } from "./schemas";
import { Arc, PetriNet, Place, Transition } from "./PetriNet";

const entryPointComponents = ["Trigger", "Input", "Subscribe", "Webhook"];

const generatorComponents = [
    "Cron",
    "Exec",
    "Code",
    "Document Aggregate",
    "DB Query",
    "Document Retrieve",
    "Box.com",
    "Mongo Query",
    "HTTP Request 2",
];

type PetriNetBuilderOptions = { debug?: boolean; withGenerator?: boolean };

export class PetriNetBuilder {
    private log: (message: any, ...optionalParams: any[]) => void;
    private dir: (item?: any, options?: any) => void;
    private withGenerator: boolean;
    private places: Record<string, Place> = {};
    private transitions: Record<string, Transition> = {};
    private arcs: Record<string, Arc> = {};

    constructor(options?: PetriNetBuilderOptions) {
        this.log = options?.debug ? console.log : () => {};
        this.dir = options?.debug
            ? (item?: any) => console.dir(item, { depth: null })
            : () => {};
        this.withGenerator = options?.withGenerator ?? false;
    }

    public static fromFlow(
        flow: Xill4Flow,
        options?: PetriNetBuilderOptions
    ): PetriNet {
        const builder = new PetriNetBuilder(options);
        return builder.build(flow);
    }

    private build(flow: Xill4Flow): PetriNet {
        const withGenerator = this.withGenerator;
        this.log("Starting build process...");
        const componentIdToPlaceId: Record<string, string> = {};
        const placeIdToComponentName: Record<string, string> = {};
        const componentIdToOutputTransitionIds: Record<
            string,
            Record<string, string>
        > = {};

        this.addPlaces(
            flow,
            withGenerator,
            componentIdToPlaceId,
            placeIdToComponentName
        );
        this.addTransitions(
            flow,
            componentIdToPlaceId,
            componentIdToOutputTransitionIds
        );
        this.addArcs(
            flow,
            componentIdToPlaceId,
            componentIdToOutputTransitionIds
        );
        this.log("Build process completed.");
        this.dir({
            places: this.places,
            transitions: this.transitions,
            arcs: this.arcs,
        });
        return new PetriNet({
            places: this.places,
            transitions: this.transitions,
            arcs: this.arcs,
        });
    }

    private addPlaces(
        flow: Xill4Flow,
        withGenerator: boolean,
        componentIdToPlaceId: Record<string, string>,
        placeIdToComponentName: Record<string, string>
    ) {
        this.log("Adding places...");
        for (const entry of Object.values(flow)) {
            let tokens = 0;
            if (entryPointComponents.includes(entry.component)) {
                tokens = 1;
            }
            const placeId = uuidv4();
            this.log(
                `Creating place: ${placeId} for component: ${entry.component} (${entry.id}) with tokens: ${tokens}`
            );
            this.places[placeId] = {
                id: placeId,
                tokens,
                x: entry.x,
                y: entry.y,
            };
            componentIdToPlaceId[entry.id] = placeId;
            placeIdToComponentName[
                placeId
            ] = `${entry.component} (${entry.id})`;
            if (
                withGenerator &&
                generatorComponents.includes(entry.component)
            ) {
                // Create generator transition
                const transitionId = uuidv4();
                this.log(
                    `Creating generator transition: ${transitionId} for place: ${placeId}`
                );
                this.transitions[transitionId] = {
                    id: transitionId,
                    x: entry.x + 10,
                    y: entry.y - 60,
                    orientation: 90,
                };
                // Create generator arcs
                const arcFromPlaceId = uuidv4();
                const arcToPlaceId = uuidv4();
                this.log(
                    `Creating generator arcs: ${arcFromPlaceId} (from place to transition), ${arcToPlaceId} (from transition to place)`
                );
                this.arcs[arcFromPlaceId] = {
                    id: arcFromPlaceId,
                    from: placeId,
                    to: transitionId,
                    weight: 1,
                };
                this.arcs[arcToPlaceId] = {
                    id: arcToPlaceId,
                    from: transitionId,
                    to: placeId,
                    weight: 2,
                };
            }
        }
    }

    private addTransitions(
        flow: Xill4Flow,
        componentIdToPlaceId: Record<string, string>,
        componentIdToOutputTransitionIds: Record<string, Record<string, string>>
    ) {
        this.log("Adding transitions...");
        // Create input/output transitions if needed
        for (const entry of Object.values(flow)) {
            const placeId = componentIdToPlaceId[entry.id];
            if (!placeId) throw new Error("Place not found");

            // Create output transitions
            const numOutputs = Object.keys(entry.connections).filter(
                (connections) => connections.length > 0
            ).length;
            let y =
                entry.y -
                Math.round((numOutputs * 30 + (numOutputs - 1) * 15) / 2) +
                15;
            for (const outputId in entry.connections) {
                const transitionId = uuidv4();
                this.log(
                    `Creating transition: ${transitionId} for output: ${outputId} of component: ${entry.id}`
                );
                this.transitions[transitionId] = {
                    id: transitionId,
                    x: entry.x + 60,
                    y: y,
                    orientation: 0,
                };
                y += 45;
                const arcId = uuidv4();
                this.log(
                    `Creating arc: ${arcId} from place: ${placeId} to transition: ${transitionId}`
                );
                this.arcs[arcId] = {
                    id: arcId,
                    from: placeId,
                    to: transitionId,
                    weight: 1,
                };
                if (!componentIdToOutputTransitionIds[entry.id]) {
                    componentIdToOutputTransitionIds[entry.id] = {};
                }
                componentIdToOutputTransitionIds[entry.id][outputId] =
                    transitionId;
            }
        }
    }

    private addArcs(
        flow: Xill4Flow,
        componentIdToPlaceId: Record<string, string>,
        componentIdToOutputTransitionIds: Record<string, Record<string, string>>
    ) {
        this.log("Adding arcs...");
        for (const entry of Object.values(flow)) {
            if (!Object.keys(entry.connections).length) continue;
            const outputIdToTransitionId =
                componentIdToOutputTransitionIds[entry.id];
            if (!outputIdToTransitionId)
                throw new Error("Output transition not found for: " + entry.id);
            for (const outputId of Object.keys(entry.connections)) {
                const sourceTransitionId = outputIdToTransitionId[outputId];
                if (!sourceTransitionId)
                    throw new Error(
                        "Output transition not found for: " + outputId
                    );
                for (const componentDesignId of entry.connections[outputId]) {
                    const targetPlaceId =
                        componentIdToPlaceId[componentDesignId];
                    if (!targetPlaceId)
                        throw new Error(
                            "Target place not found for: " + componentDesignId
                        );
                    const arcId = uuidv4();
                    this.log(
                        `Creating arc: ${arcId} from transition: ${sourceTransitionId} to place: ${targetPlaceId}`
                    );
                    this.arcs[arcId] = {
                        id: arcId,
                        from: sourceTransitionId,
                        to: targetPlaceId,
                        weight: 1,
                    };
                }
            }
        }
    }
}
