import { PetriNet } from "../../PetriNet";
import { AnalysisStrategy, AnalysisStrategyOptions } from "../AnalysisStrategy";

export class CyclomaticNumberAnalysis extends AnalysisStrategy<
    "cyclomaticNumber",
    number
> {
    public constructor(options?: AnalysisStrategyOptions) {
        super("cyclomaticNumber", options);
    }

    public analyse(petriNet: PetriNet) {
        const cyclomaticNumber = this.getCyclomaticNumber(petriNet);
        this.log("Cyclomatic Number:", cyclomaticNumber);
        return cyclomaticNumber;
    }

    // AN EMPIRICAL STUDY ON THE COMPLEXITY METRICS OF PETRI NETS
    // LEE GANG SOO and YOON JUNG-MO

    /**
     * Definition 2. Cyclomatic number of Petri net (CYC)
     *      CYC = ARC - (PL + TR) + 2.
     */
    private getCyclomaticNumber(petriNet: PetriNet): number {
        // Ensure at least 1 place and 1 transition for meaningful calculation based on graph theory
        if (petriNet.places.length === 0 || petriNet.transitions.length === 0) {
            this.log("No places or transitions in the Petri net, returning 0.");
            return 0;
        }
        return (
            petriNet.arcs.length -
            (petriNet.places.length + petriNet.transitions.length) +
            2
        );
    }
}
