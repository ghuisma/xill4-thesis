import { create } from "xmlbuilder2";
import { XMLBuilder } from "xmlbuilder2/lib/interfaces";
import { Arc, PetriNet, Place, Transition } from "./PetriNet";

export class PipeXMLBuilder {
    private root: XMLBuilder;

    constructor() {
        this.root = create({
            version: "1.0",
            encoding: "UTF-8",
            standalone: true,
        })
            .ele("pnml")
            .ele("net")
            .ele("token", { id: "Default", red: "0", green: "0", blue: "0" })
            .up();
        return this;
    }

    private addPlace({ id, x, y, tokens }: Place) {
        this.root = this.root
            .ele("place", { id })
            .ele("graphics")
            .ele("position", { x, y })
            .up()
            .up()
            .ele("name")
            .ele("value")
            .txt(id)
            .up()
            .up()
            .ele("initialMarking")
            .ele("value");

        if (tokens > 0) {
            this.root = this.root.txt(`Default,${tokens.toString()}`);
        }

        this.root = this.root.up().up().up();
    }

    private addTransition({ id, x, y, orientation }: Transition) {
        this.root = this.root
            .ele("transition", { id })
            .ele("graphics")
            .ele("position", { x, y })
            .up()
            .up()
            .ele("name")
            .ele("value")
            .txt(id)
            .up()
            .up();

        if (orientation !== undefined) {
            this.root = this.root
                .ele("orientation")
                .ele("value")
                .txt(orientation.toString())
                .up()
                .up();
        }

        this.root = this.root.up();
    }

    private addArc({ id, from: source, to: target, weight }: Arc) {
        this.root = this.root
            .ele("arc", { id, source, target })
            .ele("inscription")
            .ele("value")
            .txt(`Default,${weight.toString()}`)
            .up()
            .up()
            .up();
    }

    public static fromPetriNet(petriNet: PetriNet) {
        const builder = new PipeXMLBuilder();
        for (const place of petriNet.places) {
            builder.addPlace(place);
        }
        for (const transition of petriNet.transitions) {
            builder.addTransition(transition);
        }
        for (const arc of petriNet.arcs) {
            builder.addArc(arc);
        }
        return builder;
    }

    public toXML() {
        return this.root.end({ prettyPrint: true });
    }
}
