import { PetriNetXMLBuilder } from "../lib/OldPetriNetXMLBuilder";
import fs from "node:fs";

const builder = new PetriNetXMLBuilder({ debug: true });

builder
    .addPlace("p1", "200", "100", 1)
    .addTransition("t1", "300", "100")
    .addTransition("t2", "200", "200", 90)
    .addPlace("p2", "200", "300", 0)
    .addTransition("t3", "100", "300")
    .addTransition("t4", "200", "400", 90)
    .addTransition("t5", "100", "500")

    // Cycle 1
    .addArc("p1", "t1", 1)
    .addArc("t1", "p1", 1)

    // Cycle 2
    .addArc("p1", "t2", 1)
    .addArc("t2", "p2", 1)
    .addArc("p2", "t3", 1)
    .addArc("t3", "p1", 1)

    // Output transition from P2
    .addArc("p2", "t4", 1)

    // Cycle 3
    .addArc("p2", "t5", 1)
    .addArc("t5", "p2", 1);

fs.writeFileSync("./output.xml", builder.getXML(), "utf-8");

builder.getNetComplexity();
