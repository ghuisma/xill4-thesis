import { CoverabilityGraph } from "../../CoverabilityGraph";
import { PetriNet } from "../../PetriNet";
import { AnalysisStrategy, AnalysisStrategyOptions } from "../AnalysisStrategy";

type BranchingAnalysisOptions = AnalysisStrategyOptions & {
    omega?: number;
    timeout: number;
};

export class BranchingAnalysis extends AnalysisStrategy<
    "branching",
    {
        branching: number;
        omega: number | "infinity";
        timeout: number | null;
        isTimedOut: boolean;
    }
> {
    private omega?: number;
    private timeout?: number;

    public constructor(options?: BranchingAnalysisOptions) {
        super("branching", options);
        this.omega = options?.omega;
        this.timeout = options?.timeout;
    }

    public analyse(petriNet: PetriNet) {
        this.log(
            `Calculating coverability graph${
                this.timeout ? ` with timeout: ${this.timeout}ms` : ""
            }`
        );
        // if omega = infinity, it behaves as a regular reachability graph
        const coverabilityGraph = CoverabilityGraph.fromPetriNet(petriNet, {
            timeout: this.timeout,
            omega: this.omega,
        });
        const branching = this.getBranching(coverabilityGraph);
        this.log(`Branching:`, branching);

        return {
            branching,
            omega: this.omega ?? ("infinity" as const),
            timeout: this.timeout ?? null,
            isTimedOut: coverabilityGraph.isTimedOut,
        };
    }

    /**
     * Calculates the Branching of a Petri Net (PN).
     * This metric, referring to Schmidt's measure, rates the degree of nesting in the reachability graph (RG) of the PN.
     * It relates the weighted sum of decision vertices in all subgraphs of the PN's reachability graph to the weighted sum of decision vertices in the entire reachability graph.
     * A decision vertex is a vertex in the RG with two or more output edges.
     * B_PN = (sum of |D_V(RG_Ui)| for all subgraphs i) / |D_V(RG)|, if |D_V(RG)| > 0; otherwise B_PN = 0.
     * where |D_V| is the weighted sum of decision vertices, calculated as the sum over all vertices of (number of output edges of the vertex - 1).
     * @returns {number} The Branching value.
     */
    public getBranching(coverabililityGraph: CoverabilityGraph): number {
        const vertices = [...coverabililityGraph.markings];
        const numVertices = coverabililityGraph.markings.size;
        if (numVertices === 0) {
            this.log(
                "Coverability graph has no markings, returning 0 for branching."
            );
            return 0;
        }

        const decisionVertices = vertices
            .map((v) => ({
                marking: v,
                outDegree: coverabililityGraph.getOutDegree(v),
            }))
            .filter((v) => v.outDegree > 1);

        if (decisionVertices.length === 0) {
            return 0;
        }

        // 1. Calculate the denominator: |D_V(RG)|
        const denominator = decisionVertices.reduce(
            (sum, v) => sum + v.outDegree - 1,
            0
        );

        if (denominator === 0) {
            return 0;
        }

        // 2. Calculate the numerator using the simplified formula.
        // We MUST use BigInt for calculations involving powers of 2,
        // as 2^numVertices will overflow standard 'number' type very quickly.
        const two = 2n;
        const bigNumVertices = BigInt(numVertices);

        let numerator = 0n;

        // Pre-calculate 2^(|V|-2) if possible
        const powerV_minus_2 =
            numVertices >= 2 ? two ** (bigNumVertices - 2n) : 0n;

        for (const v of decisionVertices) {
            const k = BigInt(v.outDegree);

            // Simplified formula: C(v) = (k-2) * 2^(|V|-2) + 2^(|V|-1-k)
            const term1 = (k - two) * powerV_minus_2;

            const powerV_minus_1_minus_k = bigNumVertices - 1n - k;
            const term2 =
                powerV_minus_1_minus_k >= 0
                    ? two ** powerV_minus_1_minus_k
                    : 0n;

            numerator += term1 + term2;
        }

        // 3. Return the final metric
        return Number(numerator) / denominator;
    }
}
