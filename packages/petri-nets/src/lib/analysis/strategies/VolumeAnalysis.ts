import { PetriNet } from "../../PetriNet";
import { AnalysisStrategy, AnalysisStrategyOptions } from "../AnalysisStrategy";

export class VolumeAnalysis extends AnalysisStrategy<"volume", number> {
    public constructor(options?: AnalysisStrategyOptions) {
        super("volume", options);
    }

    public analyse(petriNet: PetriNet) {
        return this.getVolume(petriNet);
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
    private getVolume(petriNet: PetriNet): number {
        this.log("Calculating volume of the Petri net...");
        this.log("Places:", petriNet.places.length);
        this.log("Transitions:", petriNet.transitions.length);
        this.log("Arcs:", petriNet.arcs.length);
        const volume =
            petriNet.places.length +
            petriNet.transitions.length +
            petriNet.arcs.length;
        this.log("Volume:", volume);
        return volume;
    }
}
