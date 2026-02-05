import { PetriNetBuilder, CoverabilityGraph, xill4FlowSchema } from "../lib";
import pingPongFlow from "../../flows/Ping-Pong.json";

(async () => {
    const petriNet = PetriNetBuilder.fromFlow(
        xill4FlowSchema.parse(pingPongFlow),
        { debug: false }
    );
    console.log(petriNet.toJSON());
    const coverabilityGraph = CoverabilityGraph.fromPetriNet(petriNet);
    console.log(coverabilityGraph.toJSON());
})();
