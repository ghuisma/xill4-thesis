import {
    Analyser,
    CoverabilityGraph,
    LivenessAnalysis,
    PetriNet,
} from "../lib";

(async () => {
    const petriNet = new PetriNet({
        places: {
            p1: {
                id: "p1",
                tokens: 1,
                x: 0,
                y: 0,
            },
            p2: {
                id: "p2",
                tokens: 0,
                x: 0,
                y: 0,
            },
            // dead place:
            p3: {
                id: "p3",
                tokens: 0,
                x: 0,
                y: 0,
            },
        },
        transitions: {
            t1: {
                id: "t1",
                x: 0,
                y: 0,
                orientation: 0,
            },
            t2: {
                id: "t2",
                x: 0,
                y: 0,
                orientation: 0,
            },
            // dead transition:
            t3: {
                id: "t3",
                x: 0,
                y: 0,
                orientation: 0,
            },
        },
        arcs: {
            a1: {
                id: "a1",
                from: "p1",
                to: "t1",
                weight: 1,
            },
            a2: {
                id: "a2",
                from: "t1",
                to: "p2",
                weight: 2,
            },
            a3: {
                id: "a3",
                from: "p2",
                to: "t2",
                weight: 1,
            },
            a4: {
                id: "a4",
                from: "t2",
                to: "p1",
                weight: 2,
            },
            // dead arc:
            a5: {
                id: "a5",
                from: "p3",
                to: "t3",
                weight: 1,
            },
        },
    });
    const strategies = [
        new LivenessAnalysis({ debug: false, omega: 10, timeout: 60000 }),
    ];

    const analyser = new Analyser(strategies);

    const result = await analyser.analyse(petriNet);
    console.log("Analysis results:", result);
})();
