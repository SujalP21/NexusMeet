import { test } from "node:test";
import assert from "node:assert/strict";
import { changeBoard, newBoard, saveSnapshot } from "../src/controllers/roomNotes.js";
import { User } from "../src/models/user.model.js";
import { Recap } from "../src/models/recap.model.js";
import { getRecaps } from "../src/controllers/user.controller.js";

test("boards bound input, support reclassification and distinguish repeat calls", () => {
    const board = newBoard();
    assert.notEqual(board.sessionId, newBoard().sessionId);
    for (const text of [" ", "a".repeat(601), {}]) assert.ok(changeBoard(board, { action: "add", kind: "note", text }, "Lee"));
    const add = { action: "add", kind: "note", text: "  Friday  " };
    changeBoard(board, add, "Lee");
    const [entry] = board.entries;
    changeBoard(board, { action: "classify", kind: "decision", id: entry.id }, "Pat");
    assert.equal(entry.kind, "decision");
    assert.equal(entry.text, "Friday");
    assert.equal(entry.author, "Lee");
    assert.equal(board.revision, 2);
    while (board.entries.length < 50) changeBoard(board, add, "Lee");
    assert.ok(changeBoard(board, add, "Lee"));
});

test("saving snapshots is explicit, session-bound and personal; new items need another save", async t => {
    const board = newBoard();
    changeBoard(board, { action: "add", kind: "next", text: "Book the venue" }, "Lee");
    t.mock.method(User, "findOne", async () => ({ _id: "owner" }));
    const writes = t.mock.method(Recap, "updateOne", async () => {});
    assert.ok((await saveSnapshot(null, "team", board)).error);
    assert.equal(writes.mock.callCount(), 0);
    const saved = await saveSnapshot("a".repeat(64), "team", board);
    changeBoard(board, { action: "classify", kind: "note", id: board.entries[0].id }, "Pat");
    assert.equal(saved.revision, 1);
    const [filter, update, options] = writes.mock.calls[0].arguments;
    assert.deepEqual(filter, { owner: "owner", sessionId: board.sessionId });
    assert.equal(options.upsert, true);
    assert.equal(update.$set.entries[0].kind, "next");
    const find = t.mock.method(Recap, "find", () => ({ select: () => ({ sort: () => [] }) }));
    await getRecaps({ user: { _id: "other" } }, { json() {} });
    assert.deepEqual(find.mock.calls[0].arguments[0], { owner: "other" });
});
