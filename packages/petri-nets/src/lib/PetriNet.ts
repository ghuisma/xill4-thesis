import { z } from "zod";

const placeSchema = z.object({
    id: z.string(),
    tokens: z.number(),
    x: z.number(),
    y: z.number(),
});

export type Place = z.infer<typeof placeSchema>;

const transitionSchema = z.object({
    id: z.string(),
    x: z.number(),
    y: z.number(),
    orientation: z.optional(z.union([z.literal(0), z.literal(90)])),
});

export type Transition = z.infer<typeof transitionSchema>;

const arcSchema = z.object({
    id: z.string(),
    from: z.string(),
    to: z.string(),
    weight: z.number(),
});

export type Arc = z.infer<typeof arcSchema>;

const petriNetJSONSchema = z.object({
    places: z.record(placeSchema),
    transitions: z.record(transitionSchema),
    arcs: z.record(arcSchema),
});

type PetriNetJSON = {
    places: Record<string, Place>;
    transitions: Record<string, Transition>;
    arcs: Record<string, Arc>;
};

export class PetriNet {
    public readonly placesById: Record<string, Place>;
    public readonly transitionsById: Record<string, Transition>;
    public readonly arcsById: Record<string, Arc>;

    constructor(json: PetriNetJSON) {
        this.placesById = json.places;
        this.transitionsById = json.transitions;
        this.arcsById = json.arcs;
    }

    public static fromJSON(json: unknown): PetriNet {
        const petriNet = petriNetJSONSchema.parse(json);
        return new PetriNet(petriNet);
    }

    public toJSON(): string {
        return JSON.stringify(
            {
                places: this.placesById,
                transitions: this.transitionsById,
                arcs: this.arcsById,
            },
            null,
            4
        );
    }

    get places(): Place[] {
        return Object.values(this.placesById);
    }

    get transitions(): Transition[] {
        return Object.values(this.transitionsById);
    }

    get arcs(): Arc[] {
        return Object.values(this.arcsById);
    }
}
