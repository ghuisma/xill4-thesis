import { FileSystem, PetriNetBuilder } from "../lib";
import path from "node:path";

const sourceDirectory = "./accelerators";

FileSystem.clearOutput(path.join("/nets", sourceDirectory));

for (const { relativeFilePath, flow } of FileSystem.parseFlows(
    sourceDirectory
)) {
    const basicPetriNet = PetriNetBuilder.fromFlow(flow, { debug: false });
    FileSystem.writePetriNet(
        path.join(sourceDirectory, "/basic", relativeFilePath),
        basicPetriNet
    );
    const petriNetWithGenerator = PetriNetBuilder.fromFlow(flow, {
        debug: false,
        withGenerator: true,
    });
    FileSystem.writePetriNet(
        path.join(sourceDirectory, "/with-generator", relativeFilePath),
        petriNetWithGenerator
    );
}
