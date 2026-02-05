import { PetriNet } from "../../PetriNet";
import { AnalysisStrategy, AnalysisStrategyOptions } from "../AnalysisStrategy";

type LivenessAnalysisOptions = AnalysisStrategyOptions & {
    omega?: number;
    timeout: number;
};

type LivenessAnalysisResult = {
    isTimedOut: boolean;
    isL1Live: boolean;
    deadTransitions: string[];
};

type Marking = Record<string, number>; // placeId -> tokenCount

type ArcMap = Record<string, { placeId: string; weight: number }[]>;

export class LivenessAnalysis extends AnalysisStrategy<
    "liveness",
    LivenessAnalysisResult
> {
    private omega: number;
    private timeout: number;

    public constructor(options: LivenessAnalysisOptions) {
        super("liveness", options);
        this.omega = options?.omega ?? Infinity;
        this.timeout = options?.timeout;
    }

    public analyse(petriNet: PetriNet) {
        const { result: l1LivenessStatus, isTimedOut } = this.getL1Liveness(
            petriNet,
            this.timeout
        );
        const deadTransitions = Object.entries(l1LivenessStatus).reduce(
            (acc: string[], [transitionId, status]) => {
                if (!status) return [...acc, transitionId];
                return acc;
            },
            []
        );
        this.log("Final analysis result constructed.");
        this.dir({
            isL1Live: deadTransitions.length === 0,
            deadTransitions,
        });

        return {
            isTimedOut,
            isL1Live: deadTransitions.length === 0,
            deadTransitions,
        };
    }

    private getInitialMarking(petriNet: PetriNet): Marking {
        const marking: Marking = {};
        for (const placeId in petriNet.placesById) {
            marking[placeId] = petriNet.placesById[placeId].tokens;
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

    public getL1Liveness(
        petriNet: PetriNet,
        timeout?: number
    ): { result: Record<string, boolean>; isTimedOut: boolean } {
        const startTime = Date.now();
        this.log("Starting L1 liveness analysis...");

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

        const l1LivenessStatus: Record<string, boolean> = {};
        for (const tId in petriNet.transitionsById) {
            l1LivenessStatus[tId] = false;
        }
        const initialMarking = this.getInitialMarking(petriNet);

        const serializedInitialMarking = serializeMarking(initialMarking);
        this.log("Initial marking:");
        this.dir(serializedInitialMarking);

        const queue: string[] = [serializedInitialMarking];
        const visitedMarkings: Set<string> = new Set();
        visitedMarkings.add(serializedInitialMarking);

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

        // Check initial state for enabled transitions
        for (const tId in petriNet.transitionsById) {
            if (this.isTransitionEnabled(tId, initialMarking, inputArcsMap)) {
                l1LivenessStatus[tId] = true;
            }
        }
        this.log("Liveness status after checking initial marking:");
        this.dir(l1LivenessStatus);

        let processedCount = 0;
        this.log(
            `Starting reachability graph exploration. Visited: ${visitedMarkings.size}, Queue: ${queue.length}`
        );
        while (queue.length > 0) {
            // Check for timeout
            if (timeout !== undefined) {
                const elapsedTime = Date.now() - startTime;
                if (elapsedTime > timeout) {
                    this.log(
                        `Coverability graph construction timed out after ${timeout} ms.`
                    );
                    // throw new Error(
                    //     `Coverability graph construction timed out after ${this.timeout} ms.`
                    // );
                    return {
                        result: l1LivenessStatus,
                        isTimedOut: true,
                    };
                }
            }

            // Dequeue the next marking
            const serializedCurrentMarking = queue.shift()!;
            processedCount++;
            this.log(`\n--- Processing Marking #${processedCount} ---`);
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

                    if (!visitedMarkings.has(serializedNextMarking)) {
                        this.log(
                            `✨ New unique marking found! Adding to queue.`
                        );
                        visitedMarkings.add(serializedNextMarking);
                        queue.push(serializedNextMarking);

                        // For any new marking reached, check all transitions that might now be L1-live
                        for (const tIdToCheckLiveness in petriNet.transitionsById) {
                            if (!l1LivenessStatus[tIdToCheckLiveness]) {
                                // Only if not already confirmed
                                if (
                                    this.isTransitionEnabled(
                                        tIdToCheckLiveness,
                                        nextMarking,
                                        inputArcsMap
                                    )
                                ) {
                                    this.log(
                                        `💡 Liveness FOUND for transition '${tIdToCheckLiveness}'`
                                    );
                                    l1LivenessStatus[tIdToCheckLiveness] = true;
                                }
                            }
                        }
                    } else {
                        this.log(`… Marking already visited, ignoring.`);
                    }
                }
            }
            // Optimization: if all transitions are found to be L1-live, we can stop early.
            if (Object.values(l1LivenessStatus).every((status) => status)) {
                this.log(
                    "🎉 All transitions found to be L1-live. Stopping analysis early."
                );
                break;
            }
        }

        this.log("\n--- Liveness Analysis Finished ---");
        this.log(`Explored ${visitedMarkings.size} unique markings.`);
        this.log("Final L1 liveness status map:");
        this.dir(l1LivenessStatus);

        return { result: l1LivenessStatus, isTimedOut: false };
    }
}
