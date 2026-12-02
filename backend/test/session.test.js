import { test } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcrypt";
import { getProfile, updateProfile, login, logout, requireSession } from "../src/controllers/user.controller.js";
import { User } from "../src/models/user.model.js";

test("profile returns public fields and updates only the session owner's name", async t => {
    const user = { _id: "owner", name: "Alex", username: "alex1", token: "private", password: "private" };
    const res = { json(body) { this.body = body; }, status(code) { this.code = code; return this; } };
    getProfile({ user }, res);
    assert.deepEqual(res.body, { name: "Alex", username: "alex1" });
    const writes = t.mock.method(User, "updateOne", async () => {});
    for (const name of [" ", "x".repeat(81), null]) {
        await updateProfile({ user, body: { name } }, res);
        assert.equal(res.code, 400);
    }
    assert.equal(writes.mock.callCount(), 0);
    await updateProfile({ user, body: { name: "  Alex Reed ", username: "other" } }, res);
    assert.deepEqual(writes.mock.calls[0].arguments, [{ _id: "owner" }, { $set: { name: "Alex Reed" } }]);
    assert.deepEqual(res.body, { name: "Alex Reed", username: "alex1" });
});

test("history requires a valid unexpired bearer session", async t => {
    const find = t.mock.method(User, "findOne", async () => null);
    const response = { status(code) { this.code = code; return this; }, json() {} };
    for (const header of [undefined, "Bearer " + "a".repeat(64)]) {
        await requireSession({ get: () => header }, response, () => assert.fail("unexpected authorization"));
        assert.equal(response.code, 401);
    }
    assert.equal(find.mock.callCount(), 1);
    const query = find.mock.calls[0].arguments[0];
    assert.notEqual(query.token, "a".repeat(64));
    assert.ok(query.tokenExpiresAt.$gt instanceof Date);
});

test("login stores a digest and logout revokes that session", async t => {
    const user = { _id: "fixture", username: "sample", password: await bcrypt.hash("test-pass", 4), async save() {} };
    t.mock.method(User, "findOne", async query => {
        if (query.username) return query.username === user.username ? user : null;
        return query.token === user.token && user.tokenExpiresAt > query.tokenExpiresAt.$gt ? user : null;
    });
    t.mock.method(User, "updateOne", async query => {
        assert.equal(query._id, user._id);
        assert.equal(query.token, user.token);
        delete user.token;
        delete user.tokenExpiresAt;
    });
    const res = { json(body) { this.body = body; }, status(code) { this.code = code; return this; }, sendStatus(code) { this.code = code; } };
    await login({ body: { username: "sample", password: "test-pass" } }, res);
    const bearer = res.body.token;
    assert.equal(bearer.length, 64);
    assert.notEqual(bearer, user.token);
    const req = { get: () => "Bearer " + bearer };
    let authorized = false;
    await requireSession(req, res, () => { authorized = true; });
    assert.ok(authorized);
    await logout(req, res);
    assert.equal(res.code, 204);
    await requireSession(req, res, () => assert.fail("revoked session"));
    assert.equal(res.code, 401);
});
