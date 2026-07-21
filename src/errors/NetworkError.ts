export class NetworkError extends Error {
    /** HTTP status code, when the error originated from an HTTP response. */
    readonly statusCode?: number;

    constructor(message: string, statusCode?: number) {
        super(message);
        this.name = 'NetworkError';
        this.statusCode = statusCode;
        Object.setPrototypeOf(this, NetworkError.prototype);
    }
}