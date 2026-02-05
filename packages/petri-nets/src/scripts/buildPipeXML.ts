import { FileSystem, PipeXMLBuilder } from "../lib";

FileSystem.clearOutput("/pipe");

for (const { petriNet, relativeFilePath } of FileSystem.readPetriNets()) {
    const xmlBuilder = PipeXMLBuilder.fromPetriNet(petriNet);
    const outputFilePath = relativeFilePath.replace(/\.json$/, ".xml");
    FileSystem.writePipeXML(outputFilePath, xmlBuilder);
}
