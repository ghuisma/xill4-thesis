import { AdjacencyList } from "../../AdjacencyList";
import { PetriNet } from "../../PetriNet";
import { AnalysisStrategy, AnalysisStrategyOptions } from "../AnalysisStrategy";
import { TimeoutError } from "../TimeoutError";

type CyclesAnalysisOptions = AnalysisStrategyOptions & {
    timeout: number;
    adjacencyList: AdjacencyList;
};

export class CyclesAnalysis extends AnalysisStrategy<
    "cycles",
    {
        isTimedOut: boolean;
        cycles: number | null;
    }
> {
    private timeout: number;
    private adjacencyList: AdjacencyList;

    public constructor(options: CyclesAnalysisOptions) {
        super("cycles", options);
        this.timeout = options.timeout;
        this.adjacencyList = options.adjacencyList;
    }

    public analyse(petriNet: PetriNet) {
        const startTime = Date.now();
        try {
            const cycles = this.calcCycles(petriNet, startTime);

            return {
                isTimedOut: false,
                cycles,
            };
        } catch (error) {
            if (error instanceof TimeoutError) {
                this.log("Analysis timed out.");
                return {
                    isTimedOut: true,
                    cycles: null,
                };
            }
            throw error;
        }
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
    public calcCycles(petriNet: PetriNet, startTime: number): number {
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
            this.checkTimeout(startTime, this.timeout);
            visitedOnPath.add(currentNode); // Mark current node as visited in the current path

            // Explore neighbors
            for (const neighborNode of this.adjacencyList.list[currentNode] ||
                []) {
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
            this.checkTimeout(startTime, this.timeout);
            // For each startNode, begin a new DFS.
            // The `visitedOnPath` set is fresh for each top-level DFS call,
            // ensuring we find all elementary cycles involving `startNode`.
            dfsFindCyclesRecursive(startNode, startNode, [], new Set<string>());
        }

        this.log("Cycles found:");
        this.dir(foundUniqueCycles);

        return foundUniqueCycles.size;
    }
}
