import { PetriNetXMLBuilder } from "../lib/OldPetriNetXMLBuilder";
import fs from "node:fs";

const builder = new PetriNetXMLBuilder({ debug: true });

builder
    // module 1
    .addPlace("p1", "100", "200", 1)
    .addTransition("t1", "200", "200")
    .addPlace("p2", "300", "200", 0)
    .addTransition("t2", "200", "100")

    // Module arcs
    .addArc("p1", "t1", 1)
    .addArc("t1", "p2", 1)
    .addArc("p2", "t2", 1)
    .addArc("t2", "p1", 2);

fs.writeFileSync("./output.xml", builder.getXML(), "utf-8");

// builder.getNetComplexity();
console.dir(builder.getCoverabilityGraph(), { depth: null });
