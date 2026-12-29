import { Injectable } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import type { Prisma } from "../generated/prisma/client";
import { PrismaService } from "./prisma.service";

/** The module that emits an event declares its type: `{ name: "pledge.created"; pledgeId: string }`. */
export interface DomainEvent {
  readonly name: string;
}

export type EmitAfterCommit = <Event extends DomainEvent>(event: Event) => void;

@Injectable()
export class TransactionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly emitter: EventEmitter2,
  ) {}

  /**
   * Runs `work` in one database transaction. Its events reach the listeners only after the
   * commit; a rollback drops them. A service called inside `work` receives `tx` and
   * `emitAfterCommit` as arguments instead of starting its own transaction.
   */
  async run<T>(
    work: (tx: Prisma.TransactionClient, emitAfterCommit: EmitAfterCommit) => Promise<T>,
  ): Promise<T> {
    const events: DomainEvent[] = [];
    const result = await this.prisma.$transaction((tx) =>
      work(tx, (event) => void events.push(event)),
    );
    for (const event of events) this.emitter.emit(event.name, event);
    return result;
  }
}
