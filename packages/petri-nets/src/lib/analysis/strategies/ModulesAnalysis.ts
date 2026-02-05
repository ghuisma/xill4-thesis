import { AdjacencyList } from "../../AdjacencyList";
import { PetriNet } from "../../PetriNet";
import { AnalysisStrategy, AnalysisStrategyOptions } from "../AnalysisStrategy";
import { TimeoutError } from "../TimeoutError";

// Type for a potential module candidate
export type Module = {
    pInId: string;
    pOutId: string;
    places: Set<string>;
};

type ModulesAnalysisOptions = AnalysisStrategyOptions & {
    strategy: "smallest" | "biggest";
    timeout: number;
    adjacencyList: AdjacencyList;
};

class ModulesAnalysis<Name extends string> extends AnalysisStrategy<
    Name,
    {
        isTimedOut: boolean;
        modules: Module[] | null;
        count: number | null;
    }
> {
    private strategy: "smallest" | "biggest";
    private timeout: number;
    private adjacencyList: AdjacencyList;

    public constructor(name: Name, options: ModulesAnalysisOptions) {
        super(name, options);
        this.strategy = options.strategy;
        this.timeout = options.timeout;
        this.adjacencyList = options.adjacencyList;
    }

    public analyse(petriNet: PetriNet) {
        const startTime = Date.now();
        try {
            const candidateModules = this.calcCandidateModules(
                petriNet,
                startTime
            );
            const calcModules =
                this.strategy === "smallest"
                    ? this.calcModulesSmallestFirst.bind(this)
                    : this.calcModulesBiggestFirst.bind(this);
            const modules = calcModules(candidateModules, startTime);
            this.log(`Modules found (${this.strategy} first approach):`);
            this.dir(modules, { depth: null });
            const numModules = modules.length + 1;
            this.log("#Modules:", numModules);
            return {
                isTimedOut: false,
                modules,
                count: numModules,
            };
        } catch (error) {
            if (error instanceof TimeoutError) {
                this.log("Analysis timed out.");
                return {
                    isTimedOut: true,
                    modules: null,
                    count: null,
                };
            }
            throw error;
        }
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
        adj: Record<string, string[]>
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
    private calcCandidateModules(
        petriNet: PetriNet,
        startTime: number
    ): Module[] {
        // Handle edge case of an empty net
        if (petriNet.places.length === 0 && petriNet.transitions.length === 0) {
            return [];
        }

        const placeIds = Object.keys(petriNet.placesById);

        const candidateModules: Module[] = [];
        for (const pInId of placeIds) {
            for (const pOutId of placeIds) {
                this.checkTimeout(startTime, this.timeout);
                if (pInId === pOutId) continue; // Input and output must be different
                const pInRes = this.checkIfAllPathsReachTarget(
                    petriNet,
                    pInId,
                    pOutId,
                    this.adjacencyList.list
                );
                const pOutRes = this.checkIfAllPathsReachTarget(
                    petriNet,
                    pOutId,
                    pInId,
                    this.adjacencyList.reverseList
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

    public calcModulesSmallestFirst(
        candidateModules: Module[],
        startTime: number
    ) {
        return candidateModules
            .sort((modA, modB) => modA.places.size - modB.places.size)
            .reduce((acc: Module[], candidateModule) => {
                this.checkTimeout(startTime, this.timeout);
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

    public calcModulesBiggestFirst(
        candidateModules: Module[],
        startTime: number
    ) {
        return candidateModules
            .sort((modA, modB) => modB.places.size - modA.places.size)
            .reduce((acc: Module[], candidateModule) => {
                this.checkTimeout(startTime, this.timeout);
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
}

export class ModulesSmallestFirstAnalysis extends ModulesAnalysis<"modulesSmallestFirst"> {
    public constructor(options: Omit<ModulesAnalysisOptions, "strategy">) {
        super("modulesSmallestFirst", { ...options, strategy: "smallest" });
    }
}

export class ModulesBiggestFirstAnalysis extends ModulesAnalysis<"modulesBiggestFirst"> {
    public constructor(options: Omit<ModulesAnalysisOptions, "strategy">) {
        super("modulesBiggestFirst", { ...options, strategy: "biggest" });
    }
}
