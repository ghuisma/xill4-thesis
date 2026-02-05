import { PetriNet } from "../../PetriNet";
import { AnalysisStrategy, AnalysisStrategyOptions } from "../AnalysisStrategy";

export class AverageOutputArcsPerTransition extends AnalysisStrategy<
    "averageOutputArcsPerTransition",
    number
> {
    public constructor(options?: AnalysisStrategyOptions) {
        super("averageOutputArcsPerTransition", options);
    }

    public analyse(petriNet: PetriNet) {
        const averageOutputArcsPerTransition =
            this.getAverageOutputArcsPerTransition(petriNet);
        this.log(
            `Average output arcs per transition: ${averageOutputArcsPerTransition}`
        );
        return averageOutputArcsPerTransition;
    }

    // AN EMPIRICAL STUDY ON THE COMPLEXITY METRICS OF PETRI NETS
    // LEE GANG SOO and YOON JUNG-MO

    /**
     * TO = average number of output arcs from each transition
     */
    private getAverageOutputArcsPerTransition(petriNet: PetriNet): number {
        if (petriNet.transitions.length === 0) {
            this.log("No transitions in the Petri net, returning 0.");
            return 0;
        }

        let totalOutputArcsFromTransitions = 0;
        for (const arc of Object.values(petriNet.arcs)) {
            if (petriNet.transitionsById[arc.from]) {
                // Check if the source of the arc is a transition
                totalOutputArcsFromTransitions++;
            }
        }
        return totalOutputArcsFromTransitions / petriNet.transitions.length;
    }
}
