import { PetriNetXMLBuilder } from "../lib/OldPetriNetXMLBuilder";
import fs from "node:fs";

const builder = new PetriNetXMLBuilder({ debug: true });

builder
    // module 1
    .addPlace("p1", "100", "200", 1)
    .addTransition("t1", "200", "200")
    .addPlace("p2", "300", "200", 0)
    // connect module 1 to 2
    .addTransition("t2", "400", "200")
    // module 2 start
    .addPlace("p3", "500", "200", 0)
    .addTransition("t3", "600", "200")
    // module 3
    .addPlace("p4", "700", "300", 0)
    .addTransition("t4", "800", "300")
    .addPlace("p5", "900", "300", 0)
    // module 4
    .addPlace("p6", "700", "100", 0)
    .addTransition("t5", "800", "100")
    .addPlace("p7", "900", "100", 0)
    // module 2 end
    .addTransition("t6", "1000", "200")
    .addPlace("p8", "1100", "200", 0)
    // connect module 2 back to 1
    .addTransition("t7", "1200", "200")

    // Module arcs
    .addArc("p1", "t1", 1)
    .addArc("t1", "p2", 1)
    .addArc("p2", "t2", 1)
    .addArc("t2", "p3", 1)
    .addArc("p3", "t3", 1)
    .addArc("t3", "p4", 1)
    .addArc("t3", "p6", 1)
    .addArc("p4", "t4", 1)
    .addArc("t4", "p5", 1)
    .addArc("p5", "t6", 1)
    .addArc("p6", "t5", 1)
    .addArc("t5", "p7", 1)
    .addArc("p7", "t6", 1)
    .addArc("t6", "p8", 1)
    .addArc("p8", "t7", 1)
    .addArc("t7", "p1", 1);

fs.writeFileSync("./output.xml", builder.getXML(), "utf-8");

// builder.getNetComplexity();
console.dir(builder.getCoverabilityGraph(), { depth: null });
