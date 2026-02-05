import {
    Analyser,
    AverageOutputArcsPerPlace,
    AverageOutputArcsPerTransition,
    BranchingAnalysis,
    UnstructurednessAnalysis,
    CyclomaticNumberAnalysis,
    FileSystem,
    LevelsAnalysis,
    LivenessAnalysis,
    ModulesBiggestFirstAnalysis,
    ModulesSmallestFirstAnalysis,
    VolumeAnalysis,
    CyclesAnalysis,
} from "../lib";
import path from "node:path";
import { AdjacencyList } from "../lib/AdjacencyList";

FileSystem.clearOutput("/analysis/accelerators/basic");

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
    let i = 1;
    for (const { petriNet, relativeFilePath } of petriNets) {
        const startTime = Date.now();
        console.log(
            `(${i++}/${petriNets.length}) Processing ${relativeFilePath}...`
        );
        const adjacencyList = new AdjacencyList(petriNet);
        const { modulesBiggestFirst, modulesSmallestFirst, ...metrics } =
            await new Analyser([
                new VolumeAnalysis({ debug: false }),
                new AverageOutputArcsPerPlace({ debug: false }),
                new AverageOutputArcsPerTransition({ debug: false }),
                new CyclomaticNumberAnalysis({ debug: false }),
                new LivenessAnalysis({
                    debug: false,
                    omega: 1,
                    timeout: 60000,
                }),
                new ModulesSmallestFirstAnalysis({
                    debug: false,
                    timeout: 60000,
                    adjacencyList,
                }),
                new ModulesBiggestFirstAnalysis({
                    debug: false,
                    timeout: 60000,
                    adjacencyList,
                }),
                // new BranchingAnalysis({ debug: false, omega: 1, timeout: 60000 }),
            ]).analyse(petriNet);
        const { levels: levelsBiggestFirst } = await new Analyser([
            new LevelsAnalysis({
                debug: false,
                timeout: 60000,
                modules: modulesBiggestFirst.result.modules,
            }),
        ]).analyse(petriNet);
        const { levels: levelsSmallestFirst } = await new Analyser([
            new LevelsAnalysis({
                debug: false,
                timeout: 60000,
                modules: modulesSmallestFirst.result.modules?.reverse() ?? null,
            }),
        ]).analyse(petriNet);
        const { cycles } = await new Analyser([
            new CyclesAnalysis({
                debug: true,
                timeout: 60000,
                adjacencyList,
            }),
        ]).analyse(petriNet);
        const { unstructuredness } = await new Analyser([
            new UnstructurednessAnalysis({
                debug: true,
                adjacencyList,
                numModules: Math.max(
                    modulesBiggestFirst.result.count ?? NaN,
                    modulesSmallestFirst.result.count ?? NaN
                ),
                numCycles: cycles.result.cycles ?? NaN,
            }),
        ]).analyse(petriNet);

        const result = {
            petriNet: {
                places: petriNet.places.length,
                transitions: petriNet.transitions.length,
                arcs: petriNet.arcs.length,
            },
            metrics: {
                ...metrics,
                modulesBiggestFirst: {
                    ...modulesBiggestFirst,
                    result: {
                        isTimedOut: modulesBiggestFirst.result.isTimedOut,
                        modules: modulesBiggestFirst.result.count,
                    },
                },
                modulesSmallestFirst: {
                    ...modulesSmallestFirst,
                    result: {
                        isTimedOut: modulesSmallestFirst.result.isTimedOut,
                        modules: modulesSmallestFirst.result.count,
                    },
                },
                levelsBiggestFirst,
                levelsSmallestFirst,
                cycles,
                unstructuredness,
            },
        };

        const elapsedTime = Date.now() - startTime;
        console.log(`Analysis completed in ${elapsedTime} ms.`);
        console.log("Analysis results:");
        console.dir(result, { depth: null });
        FileSystem.writeFile(
            path.join("/analysis/accelerators/basic", relativeFilePath),
            JSON.stringify(result, null, 4)
        );
    }
})();
