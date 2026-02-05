import { PetriNet } from "../PetriNet";
import { TimeoutError } from "./TimeoutError";

export type AnalysisStrategyOptions = {
    debug?: boolean;
};

export abstract class AnalysisStrategy<Name extends string, Result> {
    public readonly name: Name;
    protected log: (message: any, ...optionalParams: any[]) => void;
    protected dir: (item?: any, options?: any) => void;

    constructor(name: Name, options?: AnalysisStrategyOptions) {
        this.name = name;
        this.log = options?.debug ? console.log : () => {};
        this.dir = options?.debug
            ? (item?: any) => console.dir(item, { depth: null })
            : () => {};
    }

    abstract analyse(data: PetriNet): Promise<Result> | Result;

    protected checkTimeout(startTime: number, timeout: number) {
        if (Date.now() - startTime > timeout) {
            throw new TimeoutError();
        }
    }
}
