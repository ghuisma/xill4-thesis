import { create } from "xmlbuilder2";
import { XMLBuilder } from "xmlbuilder2/lib/interfaces";

type Place = {
    type: "place";
    id: string;
    tokens: number;
};

type Transition = {
    type: "transition";
    id: string;
};

type Arc = {
    type: "arc";
    id: string;
    from: string;
    to: string;
    weight: number;
};

type Marking = Record<string, number>; // placeId -> tokenCount

type MarkingWithOmega = Record<string, number | "omega">; // For coverability graph output

// Type for graph representation (adjacency lists)
type AdjacencyList = Record<string, string[]>; // nodeId -> list of successor node IDs
type ReverseAdjacencyList = Record<string, string[]>; // nodeId -> list of predecessor node IDs

// Type for a potential module candidate
type Module = {
    pInId: string;
    pOutId: string;
    places: Set<string>;
};

export class PetriNetXMLBuilder {
    private log: (message: any, ...optionalParams: any[]) => void;
    private dir: (item?: any, options?: any) => void;
    private root: XMLBuilder;
    private places: Record<string, Place> = {};
    private transitions: Record<string, Transition> = {};
    private arcs: Record<string, Arc> = {};

    constructor(options?: { debug?: boolean }) {
        this.log = options?.debug ? console.log : () => {};
        this.dir = options?.debug
            ? (item?: any) => console.dir(item, { depth: null })
            : () => {};
        this.root = create({
            version: "1.0",
            encoding: "UTF-8",
            standalone: true,
        })
            .ele("pnml")
            .ele("net")
            .ele("token", { id: "Default", red: "0", green: "0", blue: "0" })
            .up();
    }

    public addPlace(id: string, x: string, y: string, tokens: number) {
        if (this.places[id]) {
            throw new Error(`Place with id ${id} already exists`);
        }
        this.places[id] = { type: "place", id, tokens };
        this.root = this.root
            .ele("place", { id })
            .ele("graphics")
            .ele("position", { x, y })
            .up()
            .up()
            .ele("name")
            .ele("value")
            .txt(id)
            .up()
            .up()
            .ele("initialMarking")
            .ele("value");

        if (tokens > 0) {
            this.root = this.root.txt(`Default,${tokens.toString()}`);
        }

        this.root = this.root.up().up().up();

        return this;
    }

    public addTransition(
        id: string,
        x: string,
        y: string,
        orientation?: 0 | 90
    ) {
        if (this.transitions[id]) {
            throw new Error(`Transition with id ${id} already exists`);
        }
        this.transitions[id] = { type: "transition", id };
        this.root = this.root
            .ele("transition", { id })
            .ele("graphics")
            .ele("position", { x, y })
            .up()
            .up()
            .ele("name")
            .ele("value")
            .txt(id)
            .up()
            .up();

        if (orientation !== undefined) {
            this.root = this.root
                .ele("orientation")
                .ele("value")
                .txt(orientation.toString())
                .up()
                .up();
        }

        this.root = this.root.up();

        return this;
    }

    public addArc(source: string, target: string, weight: number) {
        const arcId = `${source} TO ${target}`;
        if (this.arcs[arcId]) {
            // This check might be redundant if IDs are truly unique
            throw new Error(`Arc with id ${arcId} already exists`);
        }
        if (!this.places[source] && !this.transitions[source]) {
            throw new Error(`Source node ${source} does not exist`);
        }
        if (!this.places[target] && !this.transitions[target]) {
            throw new Error(`Target node ${target} does not exist`);
        }
        // Ensure correct arc types (Place -> Transition or Transition -> Place)
        const isSourcePlace = !!this.places[source];
        const isTargetPlace = !!this.places[target];
        if (isSourcePlace === isTargetPlace) {
            throw new Error(
                `Invalid arc: Cannot connect ${this.getNodeType(
                    source
                )} to ${this.getNodeType(target)}`
            );
        }

        this.arcs[arcId] = {
            type: "arc",
            id: arcId,
            from: source,
            to: target,
            weight,
        };

        this.root = this.root
            .ele("arc", { id: arcId, source, target })
            .ele("inscription")
            .ele("value")
            .txt(`Default,${weight.toString()}`)
            .up()
            .up()
            .up();

        return this;
    }

    public get numPlaces(): number {
        return Object.keys(this.places).length;
    }

    public get numTransitions(): number {
        return Object.keys(this.transitions).length;
    }

    public get numArcs(): number {
        return Object.keys(this.arcs).length;
    }

    public getXML() {
        return this.root.end({ prettyPrint: true });
    }

    private getNodeType(nodeId: string): "place" | "transition" | "unknown" {
        if (this.places[nodeId]) return "place";
        if (this.transitions[nodeId]) return "transition";
        return "unknown";
    }

    private getInitialMarking(): Marking {
        const marking: Marking = {};
        for (const placeId in this.places) {
            marking[placeId] = this.places[placeId].tokens;
        }
        return marking;
    }

    private stringifyMarking(marking: Marking): string {
        // Sort by place ID to ensure consistent string representation
        return Object.keys(marking)
            .sort()
            .map((placeId) => `${placeId}:${marking[placeId]}`)
            .join(",");
    }

    private isTransitionEnabled(
        transitionId: string,
        marking: Marking,
        inputArcsMap: Record<string, { placeId: string; weight: number }[]>
    ): boolean {
        const inputs = inputArcsMap[transitionId] || [];
        if (
            inputs.length === 0 &&
            Object.values(this.arcs).some((arc) => arc.to === transitionId)
        ) {
            // Has an arc pointing to it, but no valid input place identified in map (could be source transition)
            // This logic might need refinement based on how you model source/sink transitions without explicit places.
            // For standard P/T nets, a transition needs input places to be enabled by tokens.
            // If it has no input places, it's often considered always enabled (or never, depending on formalism).
            // Assuming standard behavior: if no input places, it's NOT enabled by tokens.
        }
        // If a transition has no input places defined by arcs from places,
        // it cannot be enabled by tokens. Some formalisms treat such transitions
        // as always enabled if they are source transitions, but typically they need input.
        // If it has input arcs, check them:
        for (const arc of inputs) {
            if ((marking[arc.placeId] || 0) < arc.weight) {
                return false; // Not enough tokens in an input place
            }
        }
        // If it has no input arcs from places, it is only enabled if there are truly no input arcs defined for it.
        // An arc from another transition doesn't count for enabling.
        // This check handles transitions with no input places.
        // If the `inputs` array is empty because there are no arcs from a PLACE to this transition,
        // it's not token-enabled. However, if there are NO arcs at all pointing to it,
        // some interpretations might consider it a source transition (always enabled).
        // Here, we assume enabling requires tokens from input places.
        const hasActualInputPlaceArcs = Object.values(this.arcs).some(
            (a) => a.to === transitionId && this.places[a.from]
        );
        if (!hasActualInputPlaceArcs) {
            // It's a source transition (no input places).
            // Conventionally, these are often considered always enabled *if they are meant to initiate flow*.
            // For L1 liveness, we care if it *can* fire. If it has no preconditions via places, it can.
            // However, if the goal is strict P/T net semantics, a transition without input *places*
            // doesn't consume tokens and its enabling is special.
            // Let's assume for now that if `inputs` (from places) is empty, it's enabled.
            // This specific case might need adjustment based on the exact Petri net formalism you're adhering to.
            // A common interpretation is: if a transition has no input places, it is *always* enabled.
            return true; // No token preconditions from places
        }

        return inputs.length > 0; // If it had input places, all conditions were met
    }

    private fireTransition(
        transitionId: string,
        currentMarking: Marking,
        inputArcsMap: Record<string, { placeId: string; weight: number }[]>,
        outputArcsMap: Record<string, { placeId: string; weight: number }[]>
    ): Marking {
        const nextMarking = { ...currentMarking };
        const inputs = inputArcsMap[transitionId] || [];
        const outputs = outputArcsMap[transitionId] || [];

        // Consume tokens
        for (const arc of inputs) {
            nextMarking[arc.placeId] =
                (nextMarking[arc.placeId] || 0) - arc.weight;
        }

        // Produce tokens
        for (const arc of outputs) {
            nextMarking[arc.placeId] =
                (nextMarking[arc.placeId] || 0) + arc.weight;
        }
        return nextMarking;
    }

    public getL1Liveness(): Record<string, boolean> {
        const l1LivenessStatus: Record<string, boolean> = {};
        for (const tId in this.transitions) {
            l1LivenessStatus[tId] = false;
        }

        const initialMarking = this.getInitialMarking();
        const queue: Marking[] = [initialMarking];
        const visitedMarkings = new Set<string>([
            this.stringifyMarking(initialMarking),
        ]);

        // Pre-process arcs for efficiency
        const inputArcsMap: Record<
            string,
            { placeId: string; weight: number }[]
        > = {};
        const outputArcsMap: Record<
            string,
            { placeId: string; weight: number }[]
        > = {};

        for (const arc of Object.values(this.arcs)) {
            if (this.transitions[arc.to] && this.places[arc.from]) {
                // Arc from Place to Transition
                if (!inputArcsMap[arc.to]) inputArcsMap[arc.to] = [];
                inputArcsMap[arc.to].push({
                    placeId: arc.from,
                    weight: arc.weight,
                });
            } else if (this.places[arc.to] && this.transitions[arc.from]) {
                // Arc from Transition to Place
                if (!outputArcsMap[arc.from]) outputArcsMap[arc.from] = [];
                outputArcsMap[arc.from].push({
                    placeId: arc.to,
                    weight: arc.weight,
                });
            }
        }

        // Check initial state for enabled transitions
        for (const tId in this.transitions) {
            if (this.isTransitionEnabled(tId, initialMarking, inputArcsMap)) {
                l1LivenessStatus[tId] = true;
            }
        }

        let head = 0;
        while (head < queue.length) {
            const currentMarking = queue[head++]; // Dequeue

            // Try to fire all transitions from currentMarking
            for (const tIdToFire in this.transitions) {
                if (
                    this.isTransitionEnabled(
                        tIdToFire,
                        currentMarking,
                        inputArcsMap
                    )
                ) {
                    // If tIdToFire is enabled, it contributes to its L1 liveness if not already found.
                    // (This is already implicitly handled by checking all transitions in new markings below)

                    const nextMarking = this.fireTransition(
                        tIdToFire,
                        currentMarking,
                        inputArcsMap,
                        outputArcsMap
                    );
                    const nextMarkingStr = this.stringifyMarking(nextMarking);

                    if (!visitedMarkings.has(nextMarkingStr)) {
                        visitedMarkings.add(nextMarkingStr);
                        queue.push(nextMarking);

                        // For any new marking reached, check all transitions that might now be L1-live
                        for (const tIdToCheckLiveness in this.transitions) {
                            if (!l1LivenessStatus[tIdToCheckLiveness]) {
                                // Only if not already confirmed
                                if (
                                    this.isTransitionEnabled(
                                        tIdToCheckLiveness,
                                        nextMarking,
                                        inputArcsMap
                                    )
                                ) {
                                    l1LivenessStatus[tIdToCheckLiveness] = true;
                                }
                            }
                        }
                    }
                }
            }
            // Optimization: if all transitions are found to be L1-live, we can stop early.
            if (Object.values(l1LivenessStatus).every((status) => status)) {
                break;
            }
        }

        return l1LivenessStatus;
    }

    // AN EMPIRICAL STUDY ON THE COMPLEXITY METRICS OF PETRI NETS
    // LEE GANG SOO and YOON JUNG-MO

    /**
     *  Definition 1. Volume of a Petri net (VOL):
     *      VOL = PL + TR + ARC
     *
     *  where PL = number of places, TR = number of transitions, and ARC = number of arcs.
     *
     *  The hypothesis that the greater the volume metric,
     *  the more complex is the Petri net, is an intuititive one.
     *  However, the hypothesis that the greater the volume
     *  metric, the more complex the analysis is not an
     *  intuitive one, but should be approved by analytical or
     *  empirical study, which we will discuss in Section 4.
     */
    public getVolume(): number {
        return this.numPlaces + this.numTransitions + this.numArcs;
    }

    /**
     * PO = average number of output arcs from each place
     */
    public getAverageOutputArcsPerPlace(): number {
        if (this.numPlaces === 0) {
            return 0;
        }

        let totalOutputArcsFromPlaces = 0;
        for (const arc of Object.values(this.arcs)) {
            if (this.places[arc.from]) {
                // Check if the source of the arc is a place
                totalOutputArcsFromPlaces++;
            }
        }
        return totalOutputArcsFromPlaces / this.numPlaces;
    }

    /**
     * TO = average number of output arcs from each transition
     */
    public getAverageOutputArcsPerTransition(): number {
        if (this.numTransitions === 0) {
            return 0;
        }

        let totalOutputArcsFromTransitions = 0;
        for (const arc of Object.values(this.arcs)) {
            if (this.transitions[arc.from]) {
                // Check if the source of the arc is a transition
                totalOutputArcsFromTransitions++;
            }
        }
        return totalOutputArcsFromTransitions / this.numTransitions;
    }

    /**
     * Definition 2. Cyclomatic number of Petri net (CYC)
     *      CYC = ARC - (PL + TR) + 2.
     */
    public getCyclomaticNumber(): number {
        // Ensure at least 1 place and 1 transition for meaningful calculation based on graph theory
        if (this.numPlaces === 0 || this.numTransitions === 0) return 0; // Or handle as appropriate
        return this.numArcs - (this.numPlaces + this.numTransitions) + 2;
    }

    // Complexity metrics for Petri net based logic control algorithms
    // by Frey et al.

    /**
     * Builds adjacency lists for graph traversal.
     */
    private buildGraph(): { adj: AdjacencyList; revAdj: ReverseAdjacencyList } {
        const adj: AdjacencyList = {};
        const revAdj: ReverseAdjacencyList = {};
        const allNodes = { ...this.places, ...this.transitions };

        // Initialize lists for all nodes
        Object.keys(allNodes).forEach((nodeId) => {
            adj[nodeId] = [];
            revAdj[nodeId] = [];
        });

        // Populate lists based on arcs
        Object.values(this.arcs).forEach((arc) => {
            if (allNodes[arc.from] && allNodes[arc.to]) {
                adj[arc.from]?.push(arc.to);
                revAdj[arc.to]?.push(arc.from);
            }
        });

        return { adj, revAdj };
    }

    /**
     * Performs Depth-First Search (DFS) to check all paths from `startNode`
     * can reach `targetNode` with the given adjacency list.
     * @param startNode The starting node ID.
     * @param adj The adjacency list to use (forward or reverse).
     * @returns A Set containing the IDs of all reachable nodes (including startNode).
     */
    private checkIfAllPathsReachTarget(
        startPlace: string,
        targetPlace: string,
        adj: AdjacencyList
    ) {
        const allVisited = new Set<string>();
        if (!this.places[startPlace])
            throw new Error(`Start place ${startPlace} not found in the net.`);
        if (!this.places[targetPlace])
            throw new Error(
                `Target place ${targetPlace} not found in the net.`
            );

        // precondition: there must be at least 2 places and 1 transition in a minimum module:
        if (adj[startPlace].length < 1)
            return {
                isTargetReached: false,
                allVisited,
            };

        const traversePaths = (
            currentPlace: string,
            visited = new Set<string>()
        ): boolean => {
            visited.add(currentPlace);
            allVisited.add(currentPlace);

            return (adj[currentPlace] || [])
                .flatMap((transition) => {
                    if (!this.transitions[transition])
                        throw new Error(
                            `Transition ${transition} not found in the net.`
                        );
                    return (adj[transition] || []).map((neighborPlace) => {
                        if (!this.places[neighborPlace])
                            throw new Error(
                                `Neighbor place ${neighborPlace} not found in the net.`
                            );
                        allVisited.add(neighborPlace);
                        if (neighborPlace === targetPlace) {
                            // found target on this path
                            return true;
                        }
                        if (visited.has(neighborPlace)) {
                            // counterexample: reached the end of this path, target not found
                            return false;
                        }
                        return traversePaths(neighborPlace, new Set(visited));
                    });
                })
                .every(Boolean);
        };

        return {
            isTargetReached: traversePaths(startPlace),
            allVisited,
        };
    }

    /**
     * Calculates the number of modules in the Petri net based on the definition:
     * "A module is an independent part of the PN with exactly one input place
     * and one output place. The minimal module consists of at least two places
     * and one transition. The main PN is also counted as one module"
     * This version finds all structurally valid modules and counts the unique ones.
     *
     * @returns The total number of modules found.
     */
    public calcCandidateModules(
        adj: AdjacencyList,
        revAdj: AdjacencyList
    ): Module[] {
        // Handle edge case of an empty net
        if (this.numPlaces === 0 && this.numTransitions === 0) {
            return [];
        }

        const placeIds = Object.keys(this.places);

        const candidateModules: Module[] = [];
        for (const pInId of placeIds) {
            for (const pOutId of placeIds) {
                if (pInId === pOutId) continue; // Input and output must be different
                const pInRes = this.checkIfAllPathsReachTarget(
                    pInId,
                    pOutId,
                    adj
                );
                const pOutRes = this.checkIfAllPathsReachTarget(
                    pOutId,
                    pInId,
                    revAdj
                );

                if (pInRes.isTargetReached && pOutRes.isTargetReached) {
                    const signature = [...pInRes.allVisited].reduce(
                        (acc, p) => acc + p,
                        ""
                    );
                    this.log(
                        `Candidate module: ${pInId} -> ${pOutId} (${signature})`
                    );

                    candidateModules.push({
                        pInId,
                        pOutId,
                        places: pInRes.allVisited,
                    });
                }
            }
        }
        return candidateModules;
    }

    public calcModulesSmallestFirst(candidateModules: Module[]) {
        return candidateModules
            .sort((modA, modB) => modA.places.size - modB.places.size)
            .reduce((acc: Module[], candidateModule) => {
                if (
                    acc.every((module) => {
                        return (
                            // completely disjunct
                            [...module.places].every(
                                (place) => !candidateModule.places.has(place)
                            ) ||
                            // completely subsumed, no overlap in/out places
                            ([...module.places].every((place) =>
                                candidateModule.places.has(place)
                            ) &&
                                !module.places.has(candidateModule.pInId) &&
                                !module.places.has(candidateModule.pOutId))
                        );
                    })
                ) {
                    return [...acc, candidateModule];
                }
                return acc;
            }, []);
    }

    public calcModulesBiggestFirst(candidateModules: Module[]) {
        return candidateModules
            .sort((modA, modB) => modB.places.size - modA.places.size)
            .reduce((acc: Module[], candidateModule) => {
                if (
                    acc.every((module) => {
                        return (
                            // Completely disjunct
                            [...candidateModule.places].every(
                                (place) => !module.places.has(place)
                            ) ||
                            ([...candidateModule.places].every((place) =>
                                module.places.has(place)
                            ) &&
                                !candidateModule.places.has(module.pInId) &&
                                !candidateModule.places.has(module.pOutId))
                        );
                    })
                ) {
                    return [...acc, candidateModule];
                }
                return acc;
            }, []);
    }

    // precondition: modules sorted from big to small
    public calcLevels(modules: Module[]) {
        const levelMap = modules.reduce(
            (levelMap: Record<string, number>, module, index) => {
                const signature = `${module.pInId}${module.pOutId}`;
                for (const processedModule of modules
                    .slice(0, index)
                    .reverse()) {
                    // `module` is not a submodule of `prevModule`
                    if (
                        !processedModule.places.has(module.pInId) ||
                        !processedModule.places.has(module.pOutId)
                    ) {
                        continue;
                    }
                    const parentSignature = `${processedModule.pInId}${processedModule.pOutId}`;
                    const parentLevel = levelMap[parentSignature];
                    levelMap[signature] = parentLevel + 1;
                    return levelMap;
                }

                // level 2 (level 1 is reservered for the main PN)
                levelMap[signature] = 2;
                return levelMap;
            },
            {}
        );

        return Math.max(1, ...Object.values(levelMap));
    }

    /**
     * Calculates the number of distinct elementary cycles in the Petri Net.
     * A cycle is defined as a sequence of arcs (n0, n1), (n1, n2), ..., (nk-1, nk) where nk = n0,
     * forming a path from a node back to itself.
     * An elementary cycle is one in which no node appears more than once, except for the
     * starting/ending node.
     * Two cycles are considered equal if they contain the same set of arcs,
     * regardless of the starting node within the cycle.
     * This implementation uses a Depth-First Search (DFS) approach to find cycles
     * starting and ending at each node, and stores their canonical (sorted arc list)
     * representation in a Set to count unique cycles.
     * @returns {number} The total number of distinct elementary cycles in the Petri Net.
     */
    public calcCycles(): number {
        const { adj } = this.buildGraph(); // Get the adjacency list {nodeId: [neighborNodeIds...]}

        const allNodeIds = Object.keys(this.places).concat(
            Object.keys(this.transitions)
        );

        const foundUniqueCycles = new Set<string>(); // Stores canonical string representation of unique cycle arc sets

        // visitedOnPath: Set of nodes currently in the recursion stack for the current DFS traversal.
        // currentPathArcs: Array of arc IDs (e.g., "node1 TO node2") forming the current path from the DFS root.
        const dfsFindCyclesRecursive = (
            currentNode: string,
            targetNode: string, // The node where the current DFS search for cycles started
            currentPathArcs: string[],
            visitedOnPath: Set<string>
        ) => {
            visitedOnPath.add(currentNode); // Mark current node as visited in the current path

            // Explore neighbors
            for (const neighborNode of adj[currentNode] || []) {
                const arcId = `${currentNode} TO ${neighborNode}`;

                // Sanity check: ensure the arc actually exists in the Petri net's arc definition.
                // This should be true if `adj` is correctly built from `this.arcs`.
                // if (!this.arcs[arcId]) {
                //     console.warn(`Arc ${arcId} from adjacency list not found in this.arcs. Skipping.`);
                //     continue;
                // }

                if (neighborNode === targetNode) {
                    // Cycle detected: we've returned to the starting node of this DFS path.
                    const cycleArcs = [...currentPathArcs, arcId];

                    // Normalize the cycle representation by sorting its arc IDs.
                    // This ensures that cycles with the same set of arcs but different
                    // starting points or traversal orders are counted as one.
                    const canonicalCycleRepresentation = cycleArcs
                        .sort()
                        .join(",");

                    foundUniqueCycles.add(canonicalCycleRepresentation);
                } else if (!visitedOnPath.has(neighborNode)) {
                    // If the neighbor is not already in the current path, continue DFS.
                    // Pass a copy of currentPathArcs and visitedOnPath if modifying them directly,
                    // or manage backtracking as done here.

                    dfsFindCyclesRecursive(
                        neighborNode,
                        targetNode,
                        [...currentPathArcs, arcId], // Add current arc to the path for the next step
                        visitedOnPath // Pass the same set, backtracking will clean it up
                    );
                }

                // If neighborNode IS in visitedOnPath but is NOT targetNode,
                // this means we've encountered a node already in the current path,
                // forming a cycle that doesn't end at `targetNode`.
                // This specific cycle will be found when DFS starts from one of its own nodes.
                // This helps in finding elementary cycles relative to `targetNode`.
            }

            // Backtrack: remove currentNode from visitedOnPath as we leave this path
            visitedOnPath.delete(currentNode);
        };

        // Perform DFS starting from each node in the Petri Net.
        // Each node acts as a potential starting (and ending) point for cycles.
        for (const startNode of allNodeIds) {
            // For each startNode, begin a new DFS.
            // The `visitedOnPath` set is fresh for each top-level DFS call,
            // ensuring we find all elementary cycles involving `startNode`.
            dfsFindCyclesRecursive(startNode, startNode, [], new Set<string>());
        }

        this.log("Cycles found:");
        this.dir(foundUniqueCycles);

        return foundUniqueCycles.size;
    }

    /**
     * Calculates the Structural Complexity of a Petri Net (PN).
     * This metric rates the complexity of the PN structure itself.
     * It is defined as the ratio of the total number of arcs (|F|) in the PN to the number of modules (M) in the PN.
     * A module is an independent part of the PN with exactly one input place and one output place; the main PN is also counted as one module.
     * The structural complexity decreases if independent parts of the program are grouped into modules.
     * SC_PN = |F| / M
     * @returns {number} The Structural Complexity value.
     */
    private getStructuralComplexity(numModules: number): number {
        return this.numArcs / numModules;
    }

    /**
     * Calculates the Hierarchical Complexity of a Petri Net (PN).
     * This metric assesses the complexity arising from the hierarchical structure of the PN.
     * It is defined as the ratio of the total number of modules (M) in the SIPN to the number of hierarchical levels (L) in the SIPN.
     * A lower value indicates less complexity, suggesting a better overview of the control algorithm if a hierarchy is used.
     * HC_PN = M / L
     * @returns {number} The Hierarchical Complexity value.
     */
    public getHierarchicalComplexity(
        numModules: number,
        numLevels: number
    ): number {
        return numModules / numLevels;
    }

    /**
     * Calculates the Unstructuredness of a Petri Net (PN).
     * This metric, adapted from McCabe's cyclomatic complexity, evaluates the unstructuredness based on modules, cycles, and decision places in the PN.
     * It is defined by the formula: MCC_PN = |D_P| - M + C + 1
     * where:
     * |D_P| is the weighted sum of decision places (places with two or more output arcs, weighted by the number of output arcs minus one).
     * M is the number of modules in the PN.
     * C is the number of cycles in the PN.
     * @returns {number} The Unstructuredness value.
     */
    public getUnstructuredness(adj: AdjacencyList, numModules: number): number {
        // calculate the number of cycles
        const numCycles = this.calcCycles();
        this.log("#Cycles:", numCycles);
        // calculate the weighted sum of decision places
        const weightedSumDecisionPlaces = Object.keys(this.places).reduce(
            (acc, placeId) => {
                const numOutputArcs = adj[placeId].length;
                if (numOutputArcs < 2) return acc;
                return acc + numOutputArcs - 1;
            },
            0
        );
        this.log("Weighted sum of decision places:", weightedSumDecisionPlaces);

        return weightedSumDecisionPlaces - numModules + numCycles + 1;
    }

    /**

     * Calculates the coverability graph of the Petri net.
     * @param omegaThreshold A numerical threshold. If a place's token count reaches or exceeds this,
     * it's considered 'omega' (unbounded). Defaults to Infinity, meaning omega
     * is only introduced by the structural covering rule.
     * @returns An object containing the nodes (markings) and edges (transitions) of the coverability graph.
     * Markings can include 'omega' for token counts.
     */

    public getCoverabilityGraph(omegaThreshold: number = Infinity): {
        nodes: Record<string, MarkingWithOmega>;
        edges: Array<{ from: string; to: string; transitionId: string }>;
    } {
        this.log("Starting coverability graph calculation (optimized)...");
        this.log(`Omega threshold set to: ${omegaThreshold}`);
        const OMEGA_INTERNAL_REPR = -1;
        type MarkingWithOmegaInternal = Record<string, number>;

        const stringifyMarkingWithOmegaInternal = (
            marking: MarkingWithOmegaInternal
        ): string => {
            return Object.keys(marking)
                .sort()
                .map(
                    (pId) =>
                        `${pId}:${
                            marking[pId] === OMEGA_INTERNAL_REPR
                                ? "ω"
                                : marking[pId]
                        }`
                )
                .join(",");
        };

        const convertToExternalMarking = (
            internalMarking: MarkingWithOmegaInternal
        ): MarkingWithOmega => {
            const externalMarking: MarkingWithOmega = {};
            for (const pId in internalMarking) {
                externalMarking[pId] =
                    internalMarking[pId] === OMEGA_INTERNAL_REPR
                        ? "omega"
                        : internalMarking[pId];
            }
            return externalMarking;
        };

        let initialMarkingInternal: MarkingWithOmegaInternal =
            this.getInitialMarking();
        for (const pId in this.places) {
            if (!(pId in initialMarkingInternal)) {
                initialMarkingInternal[pId] = 0;
            }
        }

        this.log(
            "Initial marking:",
            this.stringifyMarking(initialMarkingInternal as Marking)
        );

        if (omegaThreshold !== Infinity) {
            for (const pId in initialMarkingInternal) {
                if (
                    initialMarkingInternal[pId] >= omegaThreshold &&
                    initialMarkingInternal[pId] !== OMEGA_INTERNAL_REPR
                ) {
                    initialMarkingInternal[pId] = OMEGA_INTERNAL_REPR;
                }
            }
        }

        const initialMarkingStr = stringifyMarkingWithOmegaInternal(
            initialMarkingInternal
        );
        this.log("Initial internal marking:", initialMarkingStr);

        const graphNodesOutput: Record<string, MarkingWithOmegaInternal> = {};
        const graphEdges: Array<{
            from: string;
            to: string;
            transitionId: string;
        }> = [];
        const queue: MarkingWithOmegaInternal[] = [initialMarkingInternal];
        const processedMarkingStrings = new Set<string>();
        const queuedMarkingStrings = new Set<string>([initialMarkingStr]);
        const parentMap = new Map<string, string>(); // child -> parent

        const inputArcsMap: Record<
            string,
            { placeId: string; weight: number }[]
        > = {};
        const outputArcsMap: Record<
            string,
            { placeId: string; weight: number }[]
        > = {};
        for (const arc of Object.values(this.arcs)) {
            if (this.transitions[arc.to] && this.places[arc.from]) {
                if (!inputArcsMap[arc.to]) inputArcsMap[arc.to] = [];
                inputArcsMap[arc.to].push({
                    placeId: arc.from,
                    weight: arc.weight,
                });
            } else if (this.places[arc.to] && this.transitions[arc.from]) {
                if (!outputArcsMap[arc.from]) outputArcsMap[arc.from] = [];
                outputArcsMap[arc.from].push({
                    placeId: arc.to,
                    weight: arc.weight,
                });
            }
        }

        const isTransitionEnabledOmega = (
            transitionId: string,
            marking: MarkingWithOmegaInternal
        ): boolean => {
            const inputs = inputArcsMap[transitionId] || [];
            if (inputs.length === 0) {
                const hasActualInputPlaceArcs = Object.values(this.arcs).some(
                    (a) => a.to === transitionId && this.places[a.from]
                );
                return !hasActualInputPlaceArcs;
            }
            for (const arc of inputs) {
                const tokensInPlace = marking[arc.placeId] ?? 0;
                if (
                    tokensInPlace !== OMEGA_INTERNAL_REPR &&
                    tokensInPlace < arc.weight
                ) {
                    return false;
                }
            }
            return true;
        };

        const fireTransitionOmega = (
            transitionId: string,
            currentMarking: MarkingWithOmegaInternal
        ): MarkingWithOmegaInternal => {
            const nextMarking = { ...currentMarking };
            const inputs = inputArcsMap[transitionId] || [];
            const outputs = outputArcsMap[transitionId] || [];

            for (const arc of inputs) {
                if (nextMarking[arc.placeId] !== OMEGA_INTERNAL_REPR) {
                    nextMarking[arc.placeId] =
                        (nextMarking[arc.placeId] ?? 0) - arc.weight;
                }
            }
            for (const arc of outputs) {
                if (nextMarking[arc.placeId] !== OMEGA_INTERNAL_REPR) {
                    const currentTokens = nextMarking[arc.placeId] ?? 0;
                    nextMarking[arc.placeId] = currentTokens + arc.weight;
                    if (
                        omegaThreshold !== Infinity &&
                        nextMarking[arc.placeId] >= omegaThreshold
                    ) {
                        nextMarking[arc.placeId] = OMEGA_INTERNAL_REPR;
                    }
                } else if (nextMarking[arc.placeId] === undefined) {
                    nextMarking[arc.placeId] = arc.weight;
                    if (
                        omegaThreshold !== Infinity &&
                        nextMarking[arc.placeId] >= omegaThreshold
                    ) {
                        nextMarking[arc.placeId] = OMEGA_INTERNAL_REPR;
                    }
                }
            }
            for (const pId in this.places) {
                if (!(pId in nextMarking)) {
                    nextMarking[pId] = 0;
                }
            }
            return nextMarking;
        };

        let head = 0;
        let iteration = 0;
        while (head < queue.length) {
            iteration++;
            const currentMarking = queue[head++];
            const currentMarkingStr =
                stringifyMarkingWithOmegaInternal(currentMarking);

            this.log(`--- Iteration #${iteration} ---`);
            this.log(
                `Queue: ${queue.length} items, Processed: ${
                    processedMarkingStrings.size
                } markings. Processing marking at index ${head - 1}`
            );
            this.log(`Current Marking (M): ${currentMarkingStr}`);

            if (processedMarkingStrings.has(currentMarkingStr)) {
                this.log(
                    ` -> Skipping ${currentMarkingStr}, already processed.`
                );
                continue;
            }
            processedMarkingStrings.add(currentMarkingStr);
            graphNodesOutput[currentMarkingStr] = { ...currentMarking };

            for (const tId in this.transitions) {
                if (isTransitionEnabledOmega(tId, currentMarking)) {
                    this.log(`  - Transition '${tId}' is ENABLED.`);
                    let M_prime = fireTransitionOmega(tId, currentMarking);
                    this.log(
                        `    Fired '${tId}' -> New marking (M'): ${stringifyMarkingWithOmegaInternal(
                            M_prime
                        )}`
                    );

                    // Walk up the parent chain to check for ancestors to apply the omega rule.
                    // The path to M' includes M, so we start the ancestor check from currentMarkingStr.
                    let currentAncestorStr: string | undefined =
                        currentMarkingStr;
                    while (currentAncestorStr) {
                        this.log(
                            `    - Checking for coverage against ancestor: ${currentAncestorStr}`
                        );
                        const M_ancestor = graphNodesOutput[currentAncestorStr];
                        if (!M_ancestor) {
                            this.log(
                                `      -> Ancestor ${currentAncestorStr} not found in graphNodesOutput. This should not happen.`
                            );
                            currentAncestorStr =
                                parentMap.get(currentAncestorStr);
                            continue;
                        }
                        let coversAncestor = true;
                        let strictlyGreaterThanAncestor = false;
                        const relevantPlaceIds = new Set([
                            ...Object.keys(M_prime),
                            ...Object.keys(M_ancestor),
                        ]);

                        for (const pId of relevantPlaceIds) {
                            const tokensPrime = M_prime[pId] ?? 0;
                            const tokensAncestor = M_ancestor[pId] ?? 0;

                            if (tokensAncestor === OMEGA_INTERNAL_REPR) {
                                if (tokensPrime !== OMEGA_INTERNAL_REPR) {
                                    coversAncestor = false;
                                    break;
                                }
                            } else if (tokensPrime === OMEGA_INTERNAL_REPR) {
                                strictlyGreaterThanAncestor = true;
                            } else {
                                if (tokensPrime < tokensAncestor) {
                                    coversAncestor = false;
                                    break;
                                }
                                if (tokensPrime > tokensAncestor) {
                                    strictlyGreaterThanAncestor = true;
                                }
                            }
                        }

                        if (coversAncestor && strictlyGreaterThanAncestor) {
                            this.log(
                                `    !! M' covers ancestor ${currentAncestorStr} on the path. Applying ω-rule.`
                            );
                            const M_prime_modified_by_omega_rule = {
                                ...M_prime,
                            };
                            for (const pId of relevantPlaceIds) {
                                const valPrime = M_prime[pId] ?? 0;
                                const valAncestor = M_ancestor[pId] ?? 0;

                                if (
                                    valAncestor !== OMEGA_INTERNAL_REPR &&
                                    valPrime !== OMEGA_INTERNAL_REPR &&
                                    valPrime > valAncestor
                                ) {
                                    this.log(
                                        `       - Place '${pId}' increased (${valAncestor} -> ${valPrime}). Setting to ω.`
                                    );
                                    M_prime_modified_by_omega_rule[pId] =
                                        OMEGA_INTERNAL_REPR;
                                }
                            }
                            M_prime = M_prime_modified_by_omega_rule;
                            this.log(
                                `    -> Marking after ω-rule (M''): ${stringifyMarkingWithOmegaInternal(
                                    M_prime
                                )}`
                            );
                            break;
                        }
                        currentAncestorStr = parentMap.get(currentAncestorStr);
                    }

                    const nextMarkingStr =
                        stringifyMarkingWithOmegaInternal(M_prime);
                    graphEdges.push({
                        from: currentMarkingStr,
                        to: nextMarkingStr,
                        transitionId: tId,
                    });
                    this.log(
                        `    Edge created: ${currentMarkingStr} --(${tId})--> ${nextMarkingStr}`
                    );

                    if (
                        !processedMarkingStrings.has(nextMarkingStr) &&
                        !queuedMarkingStrings.has(nextMarkingStr)
                    ) {
                        this.log(
                            `    -> Queuing new marking: ${nextMarkingStr}`
                        );
                        queuedMarkingStrings.add(nextMarkingStr);
                        parentMap.set(nextMarkingStr, currentMarkingStr);
                        this.log(
                            `    -> Parent map updated: new node '${nextMarkingStr}' has parent '${currentMarkingStr}'`
                        );
                        queue.push(M_prime);
                    } else {
                        this.log(
                            `    -> Skipping add to queue, marking already seen: ${nextMarkingStr}`
                        );
                    }
                }
            }
        }

        const finalGraphNodes: Record<string, MarkingWithOmega> = {};
        for (const mStr in graphNodesOutput) {
            finalGraphNodes[mStr] = convertToExternalMarking(
                graphNodesOutput[mStr]
            );
        }

        this.log("Coverability graph calculation finished.");
        this.log(
            `Found ${Object.keys(finalGraphNodes).length} nodes and ${
                graphEdges.length
            } edges.`
        );

        return { nodes: finalGraphNodes, edges: graphEdges };
    }

    /**
     * Calculates the Branching of a Petri Net (PN).
     * This metric, referring to Schmidt's measure, rates the degree of nesting in the reachability graph (RG) of the PN.
     * It relates the weighted sum of decision vertices in all subgraphs of the PN's reachability graph to the weighted sum of decision vertices in the entire reachability graph.
     * A decision vertex is a vertex in the RG with two or more output edges.
     * B_PN = (sum of |D_V(RG_Ui)| for all subgraphs i) / |D_V(RG)|, if |D_V(RG)| > 0; otherwise B_PN = 0.
     * where |D_V| is the weighted sum of decision vertices, calculated as the sum over all vertices of (number of output edges of the vertex - 1).
     * @returns {number} The Branching value.
     */
    public getBranching(): number {
        // TODO
        return 0;
    }

    /**
     * Calculates the Net Complexity (NC) of a Petri Net (PN).
     * This is a combined measure of structural complexity, derived from four individual metrics:
     * Structural Complexity (SC_PN), Hierarchical Complexity (HC_PN), Unstructuredness (MCC_PN), and Branching (B_PN).
     * The NC is a weighted sum of these components: NC = c1*SC_PN + c2*HC_PN + c3*MCC_PN + c4*B_PN.
     * For simplicity, the weighting factors (c_i) are often assumed to be 1.
     * @returns {number} The Net Complexity value.
     */
    public getNetComplexity(): number {
        const { adj, revAdj } = this.buildGraph();
        const candidateModules = this.calcCandidateModules(adj, revAdj);
        // approach #1
        const modules1 = this.calcModulesSmallestFirst(candidateModules);
        this.log("Modules found (smallest first approach):");
        this.dir(modules1, { depth: null });
        const numModules1 = modules1.length + 1; // main module is also counted as 1
        this.log("#Modules:", numModules1);
        const levels1 = this.calcLevels(modules1.reverse());
        this.log("#Levels:", levels1);
        // approach #2
        const modules2 = this.calcModulesBiggestFirst(candidateModules);
        this.log("Modules found (biggest first approach):");
        this.dir(modules2, { depth: null });
        const numModules2 = modules2.length + 1; // main module is also counted as 1
        this.log("#Modules:", numModules2);
        const levels2 = this.calcLevels(modules2);
        this.log("#Levels:", levels2);
        // we pick the one with the most amount of levels
        let numModules: number;
        if (levels1 === levels2) {
            // pick result with most modules
            numModules = Math.max(numModules1, numModules2);
        } else {
            // pick result with most levels
            numModules = levels1 > levels2 ? numModules1 : numModules2;
        }
        const numLevels = Math.max(levels1, levels2);
        // calculate net complexity metric
        const sc = this.getStructuralComplexity(numModules);
        this.log("Structural Complexity:", sc);
        const hc = this.getHierarchicalComplexity(numModules, numLevels);
        this.log("Hierarchical Complexity:", hc);
        const mcc = this.getUnstructuredness(adj, numModules);
        this.log("Unstructuredness:", mcc);
        const b = this.getBranching();
        this.log("Branching:", b);
        const nc = sc + hc + mcc + b;
        this.log("Net Complexity:", nc); // Smaller === better/more transparent

        // According to the function the transparency increases, if the
        // value of NC becomes smaller, however if the value of NC is
        // smaller than 10 the transparency could not be improved
        // anymore. This is because programs under a certain level of
        // complexity are quite easy to understand. The constants in
        // z(NC) are **derived empirically**. If the weighting factors in
        // NC are changed, then these constants also have to be adjusted.
        this.log("Net Complexity (Normalised):", 30 / (Math.max(10, nc) + 20));
        return nc;
    }
}
