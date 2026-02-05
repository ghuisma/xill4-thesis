export class TimeoutError extends Error {
    constructor() {
        super("Analysis timed out");
        this.name = "TimeoutError";
    }
}
