import { PetriNet } from "./PetriNet";

export class AdjacencyList {
    private adj: Record<string, string[]> = {}; // nodeId -> list of successor node IDs
    private revAdj: Record<string, string[]> = {}; // nodeId -> list of predecessor node IDs

    constructor(petriNet: PetriNet) {
        const allNodes = {
            ...petriNet.placesById,
            ...petriNet.transitionsById,
        };

        // Initialize lists for all nodes
        Object.keys(allNodes).forEach((nodeId) => {
            this.adj[nodeId] = [];
            this.revAdj[nodeId] = [];
        });

        // Populate lists based on arcs
        Object.values(petriNet.arcsById).forEach((arc) => {
            if (allNodes[arc.from] && allNodes[arc.to]) {
                this.adj[arc.from]?.push(arc.to);
                this.revAdj[arc.to]?.push(arc.from);
            }
        });
    }

    get list(): Record<string, string[]> {
        return this.adj;
    }

    get reverseList(): Record<string, string[]> {
        return this.revAdj;
    }
}
