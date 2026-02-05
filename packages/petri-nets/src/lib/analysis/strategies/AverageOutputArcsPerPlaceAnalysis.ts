import { PetriNet } from "../../PetriNet";
import { AnalysisStrategy, AnalysisStrategyOptions } from "../AnalysisStrategy";

export class AverageOutputArcsPerPlace extends AnalysisStrategy<
    "averageOutputArcsPerPlace",
    number
> {
    public constructor(options?: AnalysisStrategyOptions) {
        super("averageOutputArcsPerPlace", options);
    }

    public analyse(petriNet: PetriNet) {
        const averageOutputArcsPerPlace =
            this.getAverageOutputArcsPerPlace(petriNet);
        this.log(`Average output arcs per place: ${averageOutputArcsPerPlace}`);
        return averageOutputArcsPerPlace;
    }

    // AN EMPIRICAL STUDY ON THE COMPLEXITY METRICS OF PETRI NETS
    // LEE GANG SOO and YOON JUNG-MO

    /**
     * PO = average number of output arcs from each place
     */
    private getAverageOutputArcsPerPlace(petriNet: PetriNet): number {
        if (petriNet.places.length === 0) {
            this.log("No places in the Petri net, returning 0.");
            return 0;
        }

        let totalOutputArcsFromPlaces = 0;
        for (const arc of Object.values(petriNet.arcs)) {
            if (petriNet.placesById[arc.from]) {
                // Check if the source of the arc is a place
                totalOutputArcsFromPlaces++;
            }
        }
        return totalOutputArcsFromPlaces / petriNet.places.length;
    }
}
