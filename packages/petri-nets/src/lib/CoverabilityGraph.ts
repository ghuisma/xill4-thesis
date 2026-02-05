import { PetriNet } from "./PetriNet";
import { z } from "zod";

const markingSchema = z.record(z.union([z.number(), z.literal(Infinity)])); // placeId -> tokenCount | Infinity

type Marking = z.infer<typeof markingSchema>;

type ArcMap = Record<string, { placeId: string; weight: number }[]>;

const edgesSchema = z.record(z.string().array());

type Edges = z.infer<typeof edgesSchema>;

const coverabilityGraphDataSchema = z.object({
    markings: z.string().array(), // array of serialized markings
    edges: edgesSchema,
});

type CoverabilityGraphData = z.infer<typeof coverabilityGraphDataSchema>;

type CoverabilityGraphOptions = {
    debug?: boolean;
    data?: CoverabilityGraphData;
    omega?: number;
    timeout?: number;
};

export class CoverabilityGraph {
    private log: (message: any, ...optionalParams: any[]) => void;
    private dir: (item?: any, options?: any) => void;
    public readonly markings: Set<string> = new Set();
    public readonly edges: Edges = {};
    private _isTimedOut: boolean = false;
    private omega: number;
    private timeout?: number;

    public constructor(options?: CoverabilityGraphOptions) {
        this.log = options?.debug ? console.log : () => {};
        this.dir = options?.debug
            ? (item?: any) => console.dir(item, { depth: null })
            : () => {};
        if (options?.data) {
            this.markings = new Set(options.data.markings);
            this.edges = options.data.edges;
        }
        this.omega = options?.omega ?? Infinity;
        this.timeout = options?.timeout;
    }

    get isTimedOut(): boolean {
        return this._isTimedOut;
    }

    private getInitialMarking(petriNet: PetriNet): Marking {
        const marking: Marking = {};
        for (const placeId in petriNet.placesById) {
            const tokensInPlace = petriNet.placesById[placeId].tokens;
            marking[placeId] =
                tokensInPlace >= this.omega ? Infinity : tokensInPlace;
        }
        return marking;
    }

    private isTransitionEnabled(
        transitionId: string,
        marking: Marking,
        inputArcsMap: ArcMap
    ): boolean {
        const inputs = inputArcsMap[transitionId] || [];

        // Check if all input arcs from places have enough tokens
        for (const arc of inputs) {
            const tokensInPlace = marking[arc.placeId];
            if (tokensInPlace === undefined) {
                throw new Error(
                    `Place ${arc.placeId} not found in marking for transition ${transitionId}`
                );
            }
            if (tokensInPlace < arc.weight) {
                return false; // Not enough tokens in an input place
            }
        }

        return inputs.length > 0; // If it had input places, all conditions were met
    }

    private fireTransition(
        transitionId: string,
        currentMarking: Marking,
        inputArcsMap: ArcMap,
        outputArcsMap: ArcMap
    ): Marking {
        const nextMarking: Marking = { ...currentMarking };
        const inputs = inputArcsMap[transitionId] || [];
        const outputs = outputArcsMap[transitionId] || [];

        // Consume tokens
        for (const arc of inputs) {
            const tokensInPlace = nextMarking[arc.placeId];
            if (tokensInPlace === undefined) {
                throw new Error(
                    `Place ${arc.placeId} not found in marking for transition ${transitionId}`
                );
            } else if (tokensInPlace !== Infinity) {
                nextMarking[arc.placeId] = tokensInPlace - arc.weight;
            }
        }

        // Produce tokens
        for (const arc of outputs) {
            const tokensInPlace = nextMarking[arc.placeId];
            if (tokensInPlace === undefined) {
                throw new Error(
                    `Place ${arc.placeId} not found in marking for transition ${transitionId}`
                );
            } else if (tokensInPlace !== Infinity) {
                nextMarking[arc.placeId] = tokensInPlace + arc.weight;
            }
        }

        // Apply k-bound (omega) for coverability
        if (this.omega !== Infinity) {
            for (const placeId in nextMarking) {
                const tokensInPlace = nextMarking[placeId];
                if (tokensInPlace !== Infinity && tokensInPlace >= this.omega) {
                    nextMarking[placeId] = Infinity;
                }
            }
        }

        return nextMarking;
    }

    private buildGraph(petriNet: PetriNet) {
        const startTime = Date.now();
        this.log("Building coverability graph...");

        function serializeMarking(marking: Marking): string {
            // Sort by place ID to ensure consistent serialization order
            return Object.keys(marking)
                .sort()
                .map((placeId) => {
                    const count = marking[placeId];
                    return count === Infinity ? "ω" : count.toString();
                })
                .join(",");
        }

        // Sort place IDs once to ensure consistent deserialization order
        const placeIds = Object.keys(petriNet.placesById).sort();
        function deserializeMarking(serialized: string): Marking {
            const tokens = serialized.split(",");
            const marking: Marking = {};
            placeIds.forEach((id, index) => {
                const token = tokens[index];
                if (token === "ω") {
                    marking[id] = Infinity;
                } else {
                    marking[id] = Number(token);
                }
            });
            return marking;
        }

        const initialMarking = serializeMarking(
            this.getInitialMarking(petriNet)
        );
        this.log("Initial marking:");
        this.dir(initialMarking);

        const queue: string[] = [initialMarking];
        this.markings.add(initialMarking);

        // Pre-process arcs for efficiency
        const inputArcsMap: ArcMap = {};
        const outputArcsMap: ArcMap = {};

        for (const arc of petriNet.arcs) {
            if (
                petriNet.transitionsById[arc.to] &&
                petriNet.placesById[arc.from]
            ) {
                // Arc from Place to Transition
                if (!inputArcsMap[arc.to]) inputArcsMap[arc.to] = [];
                inputArcsMap[arc.to].push({
                    placeId: arc.from,
                    weight: arc.weight,
                });
            } else if (
                petriNet.placesById[arc.to] &&
                petriNet.transitionsById[arc.from]
            ) {
                // Arc from Transition to Place
                if (!outputArcsMap[arc.from]) outputArcsMap[arc.from] = [];
                outputArcsMap[arc.from].push({
                    placeId: arc.to,
                    weight: arc.weight,
                });
            }
        }

        let head = 0;
        this.log(`Starting coverability graph exploration`);
        while (head < queue.length) {
            // Check for timeout
            if (this.timeout !== undefined) {
                const elapsedTime = Date.now() - startTime;
                if (elapsedTime > this.timeout) {
                    this.log(
                        `Coverability graph construction timed out after ${this.timeout} ms.`
                    );
                    // throw new Error(
                    //     `Coverability graph construction timed out after ${this.timeout} ms.`
                    // );
                    this._isTimedOut = true;
                    break;
                }
            }
            // Dequeue the next marking
            const serializedCurrentMarking = queue[head++]; // Dequeue
            this.log(`\n--- Processing Marking #${head} ---`);
            this.dir(serializedCurrentMarking);

            const currentMarking = deserializeMarking(serializedCurrentMarking);

            // Try to fire all transitions from currentMarking
            for (const tIdToFire in petriNet.transitionsById) {
                if (
                    this.isTransitionEnabled(
                        tIdToFire,
                        currentMarking,
                        inputArcsMap
                    )
                ) {
                    this.log(`✅ Transition '${tIdToFire}' is ENABLED.`);

                    const nextMarking = this.fireTransition(
                        tIdToFire,
                        currentMarking,
                        inputArcsMap,
                        outputArcsMap
                    );
                    const serializedNextMarking = serializeMarking(nextMarking);
                    this.log(`🔥 Firing it produces new marking:`);
                    this.dir(nextMarking);

                    if (!this.markings.has(serializedNextMarking)) {
                        this.log(
                            `✨ New unique marking found! Adding to queue.`
                        );
                        this.markings.add(serializedNextMarking);
                        queue.push(serializedNextMarking);
                        if (!this.edges[serializedCurrentMarking]) {
                            this.edges[serializedCurrentMarking] = [];
                        }
                        this.edges[serializedCurrentMarking].push(
                            serializedNextMarking
                        );
                    } else {
                        this.log(`… Marking already visited, ignoring.`);
                    }
                }
            }
        }
    }

    public static fromPetriNet(
        petriNet: PetriNet,
        options?: Omit<CoverabilityGraphOptions, "data">
    ) {
        const coverabilityGraph = new CoverabilityGraph(options);
        coverabilityGraph.buildGraph(petriNet);
        return coverabilityGraph;
    }

    public toJSON() {
        return JSON.stringify(
            {
                markings: [...this.markings],
                edges: this.edges,
            },
            null,
            4
        );
    }

    public static fromJSON(
        json: string,
        options?: Omit<CoverabilityGraphOptions, "data" | "timeout">
    ) {
        const data = coverabilityGraphDataSchema.parse(JSON.parse(json));
        return new CoverabilityGraph({ ...options, data });
    }

    public getOutDegree(marking: string) {
        return this.edges[marking]?.length ?? 0;
    }
}
