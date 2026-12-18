import { Ack } from '@track-arcade/contracts';
import { act } from '@testing-library/react';

type Listener = (...args: unknown[]) => void;
type AckCallback = (err: Error | null, res: Ack<unknown>) => void;

/** A request the page sent, with the ack the fake server has not given yet. */
interface SentRequest {
    readonly event: string;
    readonly payload: unknown;
    answer: AckCallback | null;
}

/**
 * A socket.io client socket that talks to no server. Tests read what the page
 * sent, answer its requests and push server events to it.
 */
export class FakeSocket {
    connected = true;
    #listeners = new Map<string, Set<Listener>>();
    #requests: SentRequest[] = [];
    #autoAnswers = new Map<string, Ack<unknown>>();

    on(event: string, listener: Listener): this {
        const listeners = this.#listeners.get(event) ?? new Set<Listener>();
        listeners.add(listener);
        this.#listeners.set(event, listeners);
        return this;
    }

    off(event: string, listener: Listener): this {
        this.#listeners.get(event)?.delete(listener);
        return this;
    }

    timeout(): this {
        return this;
    }

    emit(event: string, ...args: unknown[]): this {
        const answer = args.pop() as AckCallback;
        const request: SentRequest = { event, payload: args[0], answer };
        this.#requests.push(request);

        const autoAnswer = this.#autoAnswers.get(event);
        if (autoAnswer) {
            request.answer = null;
            answer(null, autoAnswer);
        }
        return this;
    }

    /** The payloads of every `event` request sent so far, oldest first. */
    sent(event: string): unknown[] {
        return this.#requests.filter((request) => request.event === event).map((request) => request.payload);
    }

    /** Answers every future `event` request at once with `ack`. */
    answerAlways(event: string, ack: Ack<unknown>): void {
        this.#autoAnswers.set(event, ack);
    }

    /** Answers the oldest unanswered `event` request with `ack`. */
    async answer(event: string, ack: Ack<unknown>): Promise<void> {
        const request = this.#requests.find((sent) => sent.event === event && sent.answer);
        if (!request?.answer) throw new Error(`No unanswered ${event} request`);

        const answer = request.answer;
        request.answer = null;
        await act(async () => answer(null, ack));
    }

    /** Delivers a server event to the page. */
    async receive(event: string, payload: unknown): Promise<void> {
        await act(async () => {
            for (const listener of this.#listeners.get(event) ?? []) listener(payload);
        });
    }

    /** Forgets every request and answer. Listeners stay with the components that added them. */
    reset(): void {
        this.#requests = [];
        this.#autoAnswers.clear();
        this.connected = true;
    }
}

/** The one socket every test file's page gets from `io()`. */
export const mockSocket = new FakeSocket();
