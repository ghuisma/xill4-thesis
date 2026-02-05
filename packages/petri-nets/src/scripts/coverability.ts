import { CoverabilityGraph } from "../lib";
import { FileSystem } from "../lib/FileSystem";

const TIMEOUT = 10000;

(async () => {
    const petriNets = FileSystem.readPetriNets("/nets/accelerators/basic").sort(
        ({ petriNet: petriNetA }, { petriNet: petriNetB }) =>
            petriNetA.places.length +
            petriNetA.transitions.length +
            petriNetA.arcs.length -
            petriNetB.places.length -
            petriNetB.transitions.length -
            petriNetB.arcs.length
    );
    console.log(
        `Found ${petriNets.length} Petri nets to analyse. Processing them in ascending order of volume...`
    );
    for (const { petriNet, relativeFilePath } of petriNets) {
        const startTime = Date.now();
        console.log(`Processing ${relativeFilePath}...`);

        try {
            const _result = CoverabilityGraph.fromPetriNet(petriNet, {
                omega: 1,
                timeout: TIMEOUT,
            });
            const elapsedTime = Date.now() - startTime;
            console.log(`Analysis completed in ${elapsedTime} ms.`);
            // console.log(`Coverability graph for ${relativeFilePath}:`);
            // console.log(result.toJSON());
            console.log(`Successfully generated coverability graph!`);
            console.log("\n");
        } catch (error) {
            // console.log(`Error processing ${relativeFilePath}:`);
            // console.log(error);
            console.log(
                `Timeout of ${TIMEOUT} ms reached. Failed to generate coverability graph.`
            );
            console.log("\n");
        }
    }
})();
