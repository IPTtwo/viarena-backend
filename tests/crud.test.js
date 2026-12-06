import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import app, { app as namedApp } from "../src/app.js";
import User from "../models/User.js";
import Event from "../models/Event.js";

test(
  "event REST CRUD, invalid input, duplicates, and persistence after API restart",
  { timeout: 120000 },
  async (t) => {
    const database = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    const uri = database.getUri();
    await mongoose.connect(uri);
    await Promise.all(
      Object.values(mongoose.models).map((model) => model.init()),
    );
    let server = app.listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    const port = server.address().port;
    const base = `http://127.0.0.1:${port}/api`;
    t.after(async () => {
      await new Promise((resolve) => server.close(resolve));
      await mongoose.disconnect();
      await database.stop();
    });
    let cookie = "";
    const request = async (path, method = "GET", body, raw = false) => {
      const response = await fetch(base + path, {
        method,
        headers: { "Content-Type": "application/json", Cookie: cookie },
        body:
          body === undefined ? undefined : raw ? body : JSON.stringify(body),
      });
      if (response.headers.has("set-cookie"))
        cookie = response.headers.get("set-cookie").split(";")[0];
      return { status: response.status, data: await response.json() };
    };
    const account = {
      name: "CRUD Organizer",
      email: "crud@adnu.edu.ph",
      studentId: "CRUD-001",
      password: "TestingPassword123",
    };
    assert.equal(
      (await request("/auth/signup", "POST", { ...account, password: "weak" }))
        .status,
      400,
    );
    assert.equal((await request("/auth/signup", "POST", account)).status, 201);
    assert.equal((await request("/auth/signup", "POST", account)).status, 409);
    await User.updateOne(
      { email: account.email },
      { $set: { roles: ["Participant", "Organizer"] } },
    );
    assert.equal(
      (
        await request("/auth/login", "POST", {
          email: account.email,
          password: account.password,
        })
      ).status,
      200,
    );
    const fields = {
      title: "CRUD Tournament",
      category: "Esports",
      venue: "Campus Hall",
      capacity: 10,
      start: new Date(Date.now() + 86400000).toISOString(),
      end: new Date(Date.now() + 172800000).toISOString(),
      deadline: new Date(Date.now() + 3600000).toISOString(),
      cover: "https://example.com/cover.png",
      eligibility: "Campus participants",
    };
    for (const invalid of [
      { ...fields, capacity: 1.5 },
      { ...fields, title: "" },
      { ...fields, end: fields.deadline },
    ])
      assert.equal((await request("/events", "POST", invalid)).status, 400);
    assert.equal((await request("/events", "POST", "{", true)).status, 400);
    const created = await request("/events", "POST", fields);
    assert.equal(created.status, 201);
    const id = created.data.event._id;
    assert.equal(
      (
        await request(`/events/${id}`, "PUT", {
          ...fields,
          title: "Replaced tournament",
        })
      ).status,
      200,
    );
    assert.equal(
      (await request(`/events/${id}`, "PATCH", { title: "Patched tournament" }))
        .status,
      200,
    );
    assert.equal((await Event.findById(id)).cover, fields.cover);
    assert.equal(
      (await request(`/events/${id}`, "PATCH", { ownerId: id })).status,
      400,
    );
    assert.equal((await request("/events/not-an-id")).status, 400);
    assert.equal(
      (await request(`/events/${new mongoose.Types.ObjectId()}`)).status,
      404,
    );
    assert.equal((await request("/events?page=abc")).status, 400);
    assert.equal((await request("/events?category[$ne]=x")).status, 400);
    const team = { eventId: id, name: "Unique Team" };
    assert.equal(
      (await request("/workspace/actions/createTeam", "POST", team)).status,
      200,
    );
    assert.equal(
      (await request("/workspace/actions/createTeam", "POST", team)).status,
      409,
    );
    assert.equal(
      (
        await request("/workspace/actions/saveTask", "POST", {
          teamId: "invalid",
        })
      ).status,
      400,
    );
    assert.equal((await request(`/events/${id}/publish`, "POST")).status, 200);
    assert.equal((await request("/events")).data.total, 1);
    assert.equal((await request(`/events/${id}`, "DELETE")).status, 409);
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
    await mongoose.connect(uri);
    server = app.listen(port, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    assert.equal(
      (await request(`/events/${id}`)).data.event.title,
      "Patched tournament",
    );
    assert.equal((await request("/auth/me")).status, 200);
    assert.equal(
      (await request(`/events/${id}/unpublish`, "POST")).status,
      200,
    );
    assert.equal((await request(`/events/${id}`, "DELETE")).status, 200);
    assert.equal((await request(`/events/${id}`)).status, 404);
    assert.equal((await request(`/events/${id}`, "DELETE")).status, 404);
    assert.equal((await request("/workspace")).data.teams.length, 0);
  },
);

test("express application is constructed", () => {
  assert.equal(typeof app.listen, "function");
  assert.equal(app, namedApp);
});
