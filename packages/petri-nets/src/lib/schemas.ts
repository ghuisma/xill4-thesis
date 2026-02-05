import z from "zod";

const components: Record<string, string> = {
    "11jp8qv": "Cron",
    "11jvgr2": "Exec",
    "11k8foe": "Code",
    "12c16gs": "Document Aggregate",
    "14ebrrh": "Elasticsearch Bulk",
    "17risgm": "Document Store",
    "1849hrj": "Duration",
    "1apw7i3": "File Reader",
    "1b12xgi": "SPO-Migration",
    "1cu67zz": "File Writer",
    "1e11wi4": "Elasticsearch Indices",
    "1e6cs3c": "DB Query",
    "1ice4dt": "Initialize Storage",
    "1ilzeco": "Progress",
    "1j96s4i": "Conditional Split",
    "1mqmc8g": "Publish",
    "1quhybp": "Deduplicate",
    "1qy2al3": "File Hasher",
    "1r6lh6i": "Output",
    "1seh0yd": "Document Retrieve",
    "1tw93xy": "Control",
    "1vljett": "FS Operation",
    "1vw98ig": "FS Crawler",
    "1y3h7m": "Excel Reader",
    "34lvjq": "Document Update",
    "4fiinq": "Box.com",
    "7yn4da": "Excel Writer",
    "92r08k": "Document Delete",
    "9846l4": "Document Count",
    btgod4: "Template Engine",
    g9hwor: "Logger",
    ipejcu: "Mongo Query",
    j4r4x9: "Subscribe",
    koqtcg: "Binary Delete",
    lw48l8: "Delay",
    nzedml: "Binary Retrieve",
    o7msm5: "Trigger",
    pa06ho: "Print",
    pbrjdp: "Input",
    pqq3tg: "Load Mapping",
    pxn73u: "Webhook",
    qhbz6k: "HTTP Request 2",
    rk2xt9: "Counter",
    rkkgft: "Stack",
    rw5jit: "Generic Resolver",
    t0qs0a: "Binary Store",
    wb801c: "Merge Join",
};

const flowComponentsSchema = z
    .record(z.string())
    .or(z.any().transform(() => components));

const flowDesignEntrySchema = z.object({
    id: z.string(),
    component: z.string(),
    x: z.number(),
    y: z.number(),
    connections: z
        .record(
            z.string(),
            z.array(
                z.object({
                    id: z.string(),
                })
            )
        )
        .transform((connections) =>
            Object.entries(connections).reduce((acc, [outputId, value]) => {
                acc[outputId] = [...new Set(value.map((v) => v.id))];
                return acc;
            }, {} as Record<string, string[]>)
        ),
});

type FlowDesignEntry = z.infer<typeof flowDesignEntrySchema>;

const flowDesignSchema = z.record(z.any()).transform((design) => {
    const newDesign: Record<string, FlowDesignEntry> = {};
    for (const key in design) {
        const result = flowDesignEntrySchema.safeParse(design[key]);
        if (result.success) {
            newDesign[key] = result.data;
        }
    }
    return newDesign;
});

type FlowDesign = z.infer<typeof flowDesignSchema>;

export const xill4FlowSchema = z
    .object({
        components: flowComponentsSchema,
        design: flowDesignSchema,
    })
    .transform(({ components, design }) => {
        const newDesign: FlowDesign = {};
        for (const [designId, entry] of Object.entries(design)) {
            const { id, component, x, y, connections } = entry;
            newDesign[designId] = {
                id,
                component: components[component as keyof typeof components],
                x,
                y,
                connections,
            };
        }
        return newDesign;
    });

export type Xill4Flow = z.infer<typeof xill4FlowSchema>;
