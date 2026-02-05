import fs from "node:fs";
import path from "node:path";
import { Xill4Flow, xill4FlowSchema } from "./schemas";
import { PetriNet } from "./PetriNet";
import { PipeXMLBuilder } from "./PipeXMLBuilder";

export class FileSystem {
    public static OUTPUT_DIRECTORY = path.resolve("./output");

    public static parseFlow(filePath: string): Xill4Flow {
        if (!fs.existsSync(filePath)) {
            throw new Error(`File not found: ${filePath}`);
        }
        try {
            const content = fs.readFileSync(filePath, "utf-8");
            const json = JSON.parse(content);
            return xill4FlowSchema.parse(json);
        } catch (error) {
            throw new Error(`Error reading flow ${filePath}: ${error}`);
        }
    }

    public static parseFlows(
        directory: string
    ): { flow: Xill4Flow; relativeFilePath: string }[] {
        const relativePaths = FileSystem.getAllFiles(directory);
        return relativePaths.map((filePath) => ({
            flow: FileSystem.parseFlow(path.join(directory, filePath)),
            relativeFilePath: filePath,
        }));
    }

    public static writeFile(filePath: string, value: string) {
        const outputFilePath = path.join(FileSystem.OUTPUT_DIRECTORY, filePath);
        const outputDir = path.dirname(outputFilePath);
        if (!fs.existsSync(outputDir)) {
            fs.mkdirSync(outputDir, { recursive: true });
        }
        fs.writeFileSync(outputFilePath, value);
    }

    public static writePetriNet(filePath: string, petriNet: PetriNet) {
        if (!filePath.endsWith(".json")) {
            throw new Error("File name must end with .json");
        }
        FileSystem.writeFile(path.join("/nets", filePath), petriNet.toJSON());
    }

    public static writePipeXML(filePath: string, xmlBuilder: PipeXMLBuilder) {
        if (!filePath.endsWith(".xml")) {
            throw new Error("File name must end with .xml");
        }
        FileSystem.writeFile(path.join("/pipe", filePath), xmlBuilder.toXML());
    }

    public static readPetriNets(subdirectory = "/nets"): {
        petriNet: PetriNet;
        relativeFilePath: string;
    }[] {
        const directory = path.join(FileSystem.OUTPUT_DIRECTORY, subdirectory);
        const relativePaths = FileSystem.getAllFiles(directory);
        return relativePaths.map((filePath) => ({
            petriNet: FileSystem.readPetriNet(path.join(directory, filePath)),
            relativeFilePath: filePath,
        }));
    }

    public static readPetriNet(filePath: string): PetriNet {
        if (!fs.existsSync(filePath)) {
            throw new Error(`File not found: ${filePath}`);
        }
        try {
            const content = fs.readFileSync(filePath, "utf-8");
            const json = JSON.parse(content);
            return PetriNet.fromJSON(json);
        } catch (error) {
            throw new Error(`Error reading Petri net ${filePath}: ${error}`);
        }
    }

    public static clearOutput(subdirectory = "/") {
        const filePath = path.join(FileSystem.OUTPUT_DIRECTORY, subdirectory);
        if (fs.existsSync(filePath)) {
            fs.rmSync(filePath, { recursive: true });
        }
    }

    private static getAllFiles(directory: string, filePath = "/"): string[] {
        const dirents = fs.readdirSync(directory, { withFileTypes: true });
        return dirents.flatMap((dirent) => {
            return dirent.isDirectory()
                ? FileSystem.getAllFiles(
                      path.resolve(directory, dirent.name),
                      path.join(filePath, dirent.name)
                  )
                : path.join(filePath, dirent.name);
        });
    }
}
