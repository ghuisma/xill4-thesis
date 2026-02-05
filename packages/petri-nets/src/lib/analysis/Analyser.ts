import { PetriNet } from "../PetriNet";
import { AnalysisStrategy } from "./AnalysisStrategy";
import { performance } from "node:perf_hooks";

type AnalysisResult<Strategies extends AnalysisStrategy<string, any>[]> = {
    [Strategy in Strategies[number] as Strategy["name"]]: {
        duration: number;
        result: Awaited<ReturnType<Strategy["analyse"]>>;
    };
};

type AnalysisName<Strategies extends AnalysisStrategy<string, any>[]> =
    keyof AnalysisResult<Strategies>;

export class Analyser<Strategies extends AnalysisStrategy<string, any>[]> {
    private strategies: Strategies;

    constructor(strategies: Strategies) {
        this.strategies = strategies;
    }

    public async analyse(
        petriNet: PetriNet
    ): Promise<AnalysisResult<Strategies>> {
        const results: Awaited<ReturnType<Strategies[number]["analyse"]>>[] =
            [];

        for (const strategy of this.strategies) {
            console.log(`Running analysis: ${strategy.name}`);
            performance.mark(`start-${strategy.name}`);
            const result = await strategy.analyse(petriNet);
            performance.mark(`end-${strategy.name}`);
            performance.measure(
                strategy.name,
                `start-${strategy.name}`,
                `end-${strategy.name}`
            );
            results.push(result);
        }

        return this.strategies.reduce(
            (acc: AnalysisResult<Strategies>, strategy, index) => {
                const key = strategy.name as AnalysisName<Strategies>;
                (acc as any)[key] = {
                    duration: performance.getEntriesByName(
                        strategy.name,
                        "measure"
                    )[0].duration,
                    result: results[index],
                };

                performance.clearMeasures(strategy.name);

                return acc;
            },
            {} as AnalysisResult<Strategies>
        );
    }
}
