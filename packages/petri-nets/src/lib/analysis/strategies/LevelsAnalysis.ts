import { AnalysisStrategy, AnalysisStrategyOptions } from "../AnalysisStrategy";
import { TimeoutError } from "../TimeoutError";
import { Module } from "./ModulesAnalysis";

type LevelsAnalysisOptions = AnalysisStrategyOptions & {
    timeout: number;
    modules: Module[] | null;
};

export class LevelsAnalysis extends AnalysisStrategy<
    "levels",
    {
        isTimedOut: boolean;
        levels: number | null;
    }
> {
    private timeout: number;
    private modules: Module[] | null;

    public constructor(options: LevelsAnalysisOptions) {
        super("levels", options);
        this.timeout = options.timeout;
        this.modules = options.modules;
    }

    public analyse() {
        if (!this.modules) {
            this.log("No modules provided for levels analysis.");
            return {
                isTimedOut: true,
                levels: null,
            };
        }
        const startTime = Date.now();
        try {
            const levels = this.calcLevels(this.modules, startTime);
            this.log("#Levels:", levels);
            return {
                isTimedOut: false,
                levels,
            };
        } catch (error) {
            if (error instanceof TimeoutError) {
                this.log("Analysis timed out.");
                return {
                    isTimedOut: true,
                    levels: null,
                };
            }
            throw error;
        }
    }

    // precondition: modules sorted from big to small
    public calcLevels(modules: Module[], startTime: number) {
        const levelMap = modules.reduce(
            (levelMap: Record<string, number>, module, index) => {
                const signature = `${module.pInId}${module.pOutId}`;
                for (const processedModule of modules
                    .slice(0, index)
                    .reverse()) {
                    this.checkTimeout(startTime, this.timeout);
                    // `module` is not a submodule of `prevModule`
                    if (
                        !processedModule.places.has(module.pInId) ||
                        !processedModule.places.has(module.pOutId)
                    ) {
                        continue;
                    }
                    const parentSignature = `${processedModule.pInId}${processedModule.pOutId}`;
                    const parentLevel = levelMap[parentSignature];
                    levelMap[signature] = parentLevel + 1;
                    return levelMap;
                }

                // level 2 (level 1 is reservered for the main PN)
                levelMap[signature] = 2;
                return levelMap;
            },
            {}
        );

        return Math.max(1, ...Object.values(levelMap));
    }
}
