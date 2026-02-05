import { CoverabilityGraph } from "../../CoverabilityGraph";
import { PetriNet } from "../../PetriNet";
import { AnalysisStrategy, AnalysisStrategyOptions } from "../AnalysisStrategy";

// const TIMEOUTS = [1000, 2000, 4000, 8000, 16000, 32000] as const;

// type Timeout = (typeof TIMEOUTS)[number];

type NetComplexityAnalysisResult = {
    structuralComplexity: number;
    hierarchicalComplexity: number;
    unstructuredness: number;
    netComplexity: number;
    normalisedNetComplexity: number;
    // resultsPerTimeout: Record<
    //     Timeout,
    //     {
    //         coverabilityGraph: {
    //             numMarkings: number;
    //             numEdges: number;
    //             isTimedOut: boolean;
    //         };
    //         branching: number;
    //         netComplexity: number;
    //         normalisedNetComplexity: number;
    //     }
    // >;
};

// Type for graph representation (adjacency lists)
type AdjacencyList = Record<string, string[]>; // nodeId -> list of successor node IDs
type ReverseAdjacencyList = Record<string, string[]>; // nodeId -> list of predecessor node IDs

// Type for a potential module candidate
type Module = {
    pInId: string;
    pOutId: string;
    places: Set<string>;
};

type NetComplexityAnalysisOptions = AnalysisStrategyOptions & {
    // omega?: number;
};

export class NetComplexityAnalysis extends AnalysisStrategy<
    "netComplexity",
    NetComplexityAnalysisResult
> {
    // private omega?: number;

    public constructor(options?: NetComplexityAnalysisOptions) {
        super("netComplexity", options);
        // this.omega = options?.omega;
    }

    public analyse(petriNet: PetriNet) {
        const { adj, revAdj } = this.buildGraph(petriNet);
        const candidateModules = this.calcCandidateModules(
            petriNet,
            adj,
            revAdj
        );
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
        const structuralComplexity = this.getStructuralComplexity(
            petriNet,
            numModules
        );
        this.log("Structural Complexity:", structuralComplexity);
        const hierarchicalComplexity = this.getHierarchicalComplexity(
            numModules,
            numLevels
        );
        this.log("Hierarchical Complexity:", hierarchicalComplexity);
        const unstructuredness = this.getUnstructuredness(
            petriNet,
            adj,
            numModules
        );
        this.log("Unstructuredness:", unstructuredness);

        const netComplexity =
            structuralComplexity + hierarchicalComplexity + unstructuredness;
        this.log("Net Complexity:", netComplexity); // Smaller === better/more transparent

        // According to the function the transparency increases, if the
        // value of NC becomes smaller, however if the value of NC is
        // smaller than 10 the transparency could not be improved
        // anymore. This is because programs under a certain level of
        // complexity are quite easy to understand. The constants in
        // z(NC) are **derived empirically**. If the weighting factors in
        // NC are changed, then these constants also have to be adjusted.
        const normalisedNetComplexity = 30 / (Math.max(10, netComplexity) + 20);
        this.log("Net Complexity (Normalised):", normalisedNetComplexity);

        // const resultsPerTimeout =
        //     {} as NetComplexityAnalysisResult["resultsPerTimeout"];
        // for (const timeout of TIMEOUTS) {
        //     this.log(
        //         `Calculating coverability graph with timeout: ${timeout}ms`
        //     );
        //     // omega = infinity, so it behaves as a regular reachability graph
        //     const coverabilityGraph = CoverabilityGraph.fromPetriNet(petriNet, {
        //         timeout,
        //         omega: this.omega,
        //     });
        //     const branching = this.getBranching(coverabilityGraph);
        //     this.log(`Branching:`, branching);

        //     const netComplexity =
        //         structuralComplexity +
        //         hierarchicalComplexity +
        //         unstructuredness;
        //     this.log("Net Complexity:", netComplexity); // Smaller === better/more transparent

        //     // According to the function the transparency increases, if the
        //     // value of NC becomes smaller, however if the value of NC is
        //     // smaller than 10 the transparency could not be improved
        //     // anymore. This is because programs under a certain level of
        //     // complexity are quite easy to understand. The constants in
        //     // z(NC) are **derived empirically**. If the weighting factors in
        //     // NC are changed, then these constants also have to be adjusted.
        //     const normalisedNetComplexity =
        //         30 / (Math.max(10, netComplexity) + 20);
        //     this.log("Net Complexity (Normalised):", normalisedNetComplexity);

        //     resultsPerTimeout[timeout] = {
        //         coverabilityGraph: {
        //             numMarkings: coverabilityGraph.markings.size,
        //             numEdges: Object.values(coverabilityGraph.edges).flat()
        //                 .length,
        //             isTimedOut: coverabilityGraph.isTimedOut,
        //         },
        //         branching,
        //         netComplexity,
        //         normalisedNetComplexity,
        //     };

        //     if (!coverabilityGraph.isTimedOut) {
        //         break; // If the coverability graph was successfully constructed, we can stop here
        //     }
        // }

        return {
            structuralComplexity,
            hierarchicalComplexity,
            unstructuredness,
            // resultsPerTimeout,
            netComplexity,
            normalisedNetComplexity,
        };
    }

    // Complexity metrics for Petri net based logic control algorithms
    // by Frey et al.

    /**
     * Builds adjacency lists for graph traversal.
     */
    private buildGraph(petriNet: PetriNet): {
        adj: AdjacencyList;
        revAdj: ReverseAdjacencyList;
    } {
        const adj: AdjacencyList = {};
        const revAdj: ReverseAdjacencyList = {};
        const allNodes = {
            ...petriNet.placesById,
            ...petriNet.transitionsById,
        };

        // Initialize lists for all nodes
        Object.keys(allNodes).forEach((nodeId) => {
            adj[nodeId] = [];
            revAdj[nodeId] = [];
        });

        // Populate lists based on arcs
        Object.values(petriNet.arcsById).forEach((arc) => {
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
        petriNet: PetriNet,
        startPlace: string,
        targetPlace: string,
        adj: AdjacencyList
    ) {
        const allVisited = new Set<string>();
        if (!petriNet.placesById[startPlace])
            throw new Error(`Start place ${startPlace} not found in the net.`);
        if (!petriNet.placesById[targetPlace])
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
                    if (!petriNet.transitionsById[transition])
                        throw new Error(
                            `Transition ${transition} not found in the net.`
                        );
                    return (adj[transition] || []).map((neighborPlace) => {
                        if (!petriNet.placesById[neighborPlace])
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
        petriNet: PetriNet,
        adj: AdjacencyList,
        revAdj: AdjacencyList
    ): Module[] {
        // Handle edge case of an empty net
        if (petriNet.places.length === 0 && petriNet.transitions.length === 0) {
            return [];
        }

        const placeIds = Object.keys(petriNet.placesById);

        const candidateModules: Module[] = [];
        for (const pInId of placeIds) {
            for (const pOutId of placeIds) {
                if (pInId === pOutId) continue; // Input and output must be different
                const pInRes = this.checkIfAllPathsReachTarget(
                    petriNet,
                    pInId,
                    pOutId,
                    adj
                );
                const pOutRes = this.checkIfAllPathsReachTarget(
                    petriNet,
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
    public calcCycles(petriNet: PetriNet): number {
        const { adj } = this.buildGraph(petriNet); // Get the adjacency list {nodeId: [neighborNodeIds...]}

        const allNodeIds = Object.keys(petriNet.placesById).concat(
            Object.keys(petriNet.transitionsById)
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
    private getStructuralComplexity(
        petriNet: PetriNet,
        numModules: number
    ): number {
        return petriNet.arcs.length / numModules;
    }

    /**
     * Calculates the Hierarchical Complexity of a Petri Net (PN).
     * This metric assesses the complexity arising from the hierarchical structure of the PN.
     * It is defined as the ratio of the total number of modules (M) in the SIPN to the number of hierarchical levels (L) in the SIPN.
     * A lower value indicates less complexity, suggesting a better overview of the control algorithm if a hierarchy is used.
     * HC_PN = M / L
     * @returns {number} The Hierarchical Complexity value.
     */
    private getHierarchicalComplexity(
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
    private getUnstructuredness(
        petriNet: PetriNet,
        adj: AdjacencyList,
        numModules: number
    ): number {
        // calculate the number of cycles
        const numCycles = this.calcCycles(petriNet);
        this.log("#Cycles:", numCycles);
        // calculate the weighted sum of decision places
        const weightedSumDecisionPlaces = Object.keys(
            petriNet.placesById
        ).reduce((acc, placeId) => {
            const numOutputArcs = adj[placeId].length;
            if (numOutputArcs < 2) return acc;
            return acc + numOutputArcs - 1;
        }, 0);
        this.log("Weighted sum of decision places:", weightedSumDecisionPlaces);

        return weightedSumDecisionPlaces - numModules + numCycles + 1;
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
    public getBranching(coverabililityGraph: CoverabilityGraph): number {
        const vertices = [...coverabililityGraph.markings];
        const numVertices = coverabililityGraph.markings.size;
        if (numVertices === 0) {
            this.log(
                "Coverability graph has no markings, returning 0 for branching."
            );
            return 0;
        }

        const decisionVertices = vertices
            .map((v) => ({
                marking: v,
                outDegree: coverabililityGraph.getOutDegree(v),
            }))
            .filter((v) => v.outDegree > 1);

        if (decisionVertices.length === 0) {
            return 0;
        }

        // 1. Calculate the denominator: |D_V(RG)|
        const denominator = decisionVertices.reduce(
            (sum, v) => sum + v.outDegree - 1,
            0
        );

        if (denominator === 0) {
            return 0;
        }

        // 2. Calculate the numerator using the simplified formula.
        // We MUST use BigInt for calculations involving powers of 2,
        // as 2^numVertices will overflow standard 'number' type very quickly.
        const two = 2n;
        const bigNumVertices = BigInt(numVertices);

        let numerator = 0n;

        // Pre-calculate 2^(|V|-2) if possible
        const powerV_minus_2 =
            numVertices >= 2 ? two ** (bigNumVertices - 2n) : 0n;

        for (const v of decisionVertices) {
            const k = BigInt(v.outDegree);

            // Simplified formula: C(v) = (k-2) * 2^(|V|-2) + 2^(|V|-1-k)
            const term1 = (k - two) * powerV_minus_2;

            const powerV_minus_1_minus_k = bigNumVertices - 1n - k;
            const term2 =
                powerV_minus_1_minus_k >= 0
                    ? two ** powerV_minus_1_minus_k
                    : 0n;

            numerator += term1 + term2;
        }

        // 3. Return the final metric
        return Number(numerator) / denominator;
    }
}
