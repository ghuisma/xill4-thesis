import { AdjacencyList } from "../../AdjacencyList";
import { PetriNet } from "../../PetriNet";
import { AnalysisStrategy, AnalysisStrategyOptions } from "../AnalysisStrategy";

type UnstructurednessAnalysisOptions = AnalysisStrategyOptions & {
    adjacencyList: AdjacencyList;
    numModules: number;
    numCycles: number;
};

export class UnstructurednessAnalysis extends AnalysisStrategy<
    "unstructuredness",
    {
        isTimedOut: boolean;
        unstructuredness: number | null;
    }
> {
    private adjacencyList: AdjacencyList;
    private numModules: number;
    private numCycles: number;

    public constructor(options: UnstructurednessAnalysisOptions) {
        super("unstructuredness", options);
        this.adjacencyList = options.adjacencyList;
        this.numModules = options.numModules;
        this.numCycles = options.numCycles;
    }

    public analyse(petriNet: PetriNet) {
        if (isNaN(this.numModules)) {
            this.log("No modules provided for unstructuredness analysis.");
            return {
                isTimedOut: true,
                unstructuredness: null,
            };
        }
        if (isNaN(this.numCycles)) {
            this.log("No cycles provided for unstructuredness analysis.");
            return {
                isTimedOut: true,
                unstructuredness: null,
            };
        }
        const unstructuredness = this.getUnstructuredness(petriNet);

        return {
            isTimedOut: false,
            unstructuredness,
        };
    }

    /**
     * Calculates the Unstructuredness of a Petri Net (PN).
     * This metric, adapted from McCabe's cyclomatic complexity, evaluates the unstructuredness based on modules, cycles, and decision in the PN.
     * It is defined by the formula: MCC_PN = |D_P| - M + C + 1
     * where:
     * |D_P| is the weighted sum of decision places (places with two or more output arcs, weighted by the number of output arcs minus one).
     * M is the number of modules in the PN.
     * C is the number of cycles in the PN.
     * @returns {number} The Unstructuredness value.
     */
    private getUnstructuredness(petriNet: PetriNet): number {
        // calculate the weighted sum of decision places
        const weightedSumDecisionPlaces = Object.keys(
            petriNet.placesById
        ).reduce((acc, placeId) => {
            const numOutputArcs = this.adjacencyList.list[placeId].length;
            if (numOutputArcs < 2) return acc;
            return acc + numOutputArcs - 1;
        }, 0);
        this.log("Weighted sum of decision places:", weightedSumDecisionPlaces);

        return weightedSumDecisionPlaces - this.numModules + this.numCycles + 1;
    }
}
