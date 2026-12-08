import { describe, it } from "node:test";
import assert from "node:assert/strict";
import userModel from "../src/model/user.model.js";
import {
  loginController,
  logoutController,
  meController,
  signinController,
  signupController,
} from "../src/controller/auth.controller.js";
import { protect } from "../src/middleware/protect.middleware.js";
import { config } from "../src/config/env.js";
import jwt from "jsonwebtoken";
import { getAuth } from "firebase-admin/auth";

const createMockRes = () => {
  const res = {
    statusCode: 200,
    body: null,
    cookies: {},
    clearedCookies: {},
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    },
    cookie(name, val, options) {
      this.cookies[name] = { val, options };
      return this;
    },
    clearCookie(name, options) {
      this.clearedCookies[name] = options;
      return this;
    },
  };
  return res;
};

describe("Authentication & Account Linking Tests", () => {
  it("links user account when email already exists but firebaseUid is updated (prevents E11000 dup key)", async () => {
    const memoryStore = new Map();

    // Pre-populate with an existing user who has an old UID and 250 credits
    const existingUser = {
      _id: "usr_existing_1",
      firebaseUid: "old_firebase_uid_123",
      email: "mannsoni4352@gmail.com",
      name: "Mann Soni",
      profilePicture: "https://example.com/old.png",
      credits: 250,
      save: async function () {
        memoryStore.set(this._id, this);
        return this;
      },
    };
    memoryStore.set(existingUser._id, existingUser);

    const originalFindOne = userModel.findOne;
    const originalCreate = userModel.create;

    try {
      userModel.findOne = async (query) => {
        const users = Array.from(memoryStore.values());
        if (query.$or) {
          for (const condition of query.$or) {
            const match = users.find((u) => {
              if (condition.firebaseUid && u.firebaseUid === condition.firebaseUid) return true;
              if (condition.email && u.email === condition.email) return true;
              return false;
            });
            if (match) return match;
          }
        }
        return null;
      };

      userModel.create = async (doc) => {
        const id = "usr_" + Date.now();
        const created = {
          _id: id,
          ...doc,
          credits: 100,
          save: async function () {
            memoryStore.set(this._id, this);
            return this;
          },
        };
        memoryStore.set(id, created);
        return created;
      };

      // Mock Firebase Admin getAuth verification
      const originalAuth = getAuth();
      const originalVerify = originalAuth.verifyIdToken;
      originalAuth.verifyIdToken = async (token) => {
        if (token === "valid_new_google_token") {
          return {
            uid: "new_firebase_uid_456", // New Firebase UID
            email: "mannsoni4352@gmail.com", // Same email!
            name: "Mann Soni Updated",
            picture: "https://example.com/new.png",
          };
        }
        throw new Error("Invalid token");
      };

      try {
        const req = { body: { token: "valid_new_google_token" } };
        const res = createMockRes();

        await loginController(req, res);

        assert.equal(res.statusCode, 200, "Must return 200 on login");
        assert.equal(res.body.user.email, "mannsoni4352@gmail.com");
        assert.equal(res.body.user.firebaseUid, "new_firebase_uid_456", "Must update to new firebaseUid");
        assert.equal(res.body.user.credits, 250, "Must preserve existing credits and profile data");
        assert.ok(res.body.token, "Must return JWT token in body");
        assert.ok(res.cookies.token, "Must set token cookie");
      } finally {
        originalAuth.verifyIdToken = originalVerify;
      }
    } finally {
      userModel.findOne = originalFindOne;
      userModel.create = originalCreate;
    }
  });

  it("creates a brand new user when neither email nor UID exists", async () => {
    const memoryStore = new Map();

    const originalFindOne = userModel.findOne;
    const originalCreate = userModel.create;

    try {
      userModel.findOne = async () => null;
      userModel.create = async (doc) => {
        const id = "usr_new_999";
        return {
          _id: id,
          ...doc,
          credits: 100,
          save: async function () {
            memoryStore.set(this._id, this);
            return this;
          },
        };
      };

      const originalAuth = getAuth();
      const originalVerify = originalAuth.verifyIdToken;
      originalAuth.verifyIdToken = async () => ({
        uid: "brand_new_uid_789",
        email: "brandnew@example.com",
        name: "New Explorer",
        picture: "https://example.com/pic.jpg",
      });

      try {
        const req = { body: { token: "token_for_new_user" } };
        const res = createMockRes();

        await loginController(req, res);

        assert.equal(res.statusCode, 200);
        assert.equal(res.body.user.email, "brandnew@example.com");
        assert.equal(res.body.user.credits, 100);
        assert.ok(res.body.token);
      } finally {
        originalAuth.verifyIdToken = originalVerify;
      }
    } finally {
      userModel.findOne = originalFindOne;
      userModel.create = originalCreate;
    }
  });

  it("rejects login when Firebase token is missing", async () => {
    const req = { body: {} };
    const res = createMockRes();

    await loginController(req, res);
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.message, "Firebase token is required");
  });

  it("registers and signs in a local email/password user via signupController & signinController", async () => {
    const memoryStore = new Map();
    const originalFindOne = userModel.findOne;
    const originalCreate = userModel.create;

    try {
      userModel.findOne = (query) => {
        const match = Array.from(memoryStore.values()).find(
          (u) => u.email === query.email,
        );
        const result = match || null;
        return {
          select: async () => result,
          then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
        };
      };

      userModel.create = async (doc) => {
        const created = {
          _id: "usr_local_1",
          credits: 100,
          ...doc,
        };
        memoryStore.set(created.email, created);
        return created;
      };

      // 1. Sign up
      const signupReq = {
        body: {
          name: "Test User",
          email: "testuser@example.com",
          password: "password123",
        },
      };
      const signupRes = createMockRes();
      await signupController(signupReq, signupRes);

      assert.equal(signupRes.statusCode, 201);
      assert.equal(signupRes.body.user.email, "testuser@example.com");
      assert.equal(signupRes.body.user.passwordHash, undefined, "passwordHash must not be leaked");
      assert.ok(signupRes.body.token);

      // 2. Duplicate signup returns 409
      const dupRes = createMockRes();
      await signupController(signupReq, dupRes);
      assert.equal(dupRes.statusCode, 409);

      // 3. Sign in with valid password
      const signinReq = {
        body: {
          email: "testuser@example.com",
          password: "password123",
        },
      };
      const signinRes = createMockRes();
      await signinController(signinReq, signinRes);

      assert.equal(signinRes.statusCode, 200);
      assert.equal(signinRes.body.user.email, "testuser@example.com");
      assert.equal(signinRes.body.user.passwordHash, undefined);
      assert.ok(signinRes.body.token);

      // 4. Sign in with wrong password
      const badReq = {
        body: {
          email: "testuser@example.com",
          password: "wrongpassword",
        },
      };
      const badRes = createMockRes();
      await signinController(badReq, badRes);
      assert.equal(badRes.statusCode, 401);
    } finally {
      userModel.findOne = originalFindOne;
      userModel.create = originalCreate;
    }
  });

  it("handles concurrent signup E11000 duplicate email gracefully with 409", async () => {
    const originalFindOne = userModel.findOne;
    const originalCreate = userModel.create;
    try {
      userModel.findOne = async () => null;
      userModel.create = async () => {
        const err = new Error("E11000 duplicate key error");
        err.code = 11000;
        throw err;
      };

      const req = {
        body: {
          name: "Race User",
          email: "race@example.com",
          password: "password123",
        },
      };
      const res = createMockRes();
      await signupController(req, res);

      assert.equal(res.statusCode, 409);
      assert.match(res.body.message, /already exists/i);
    } finally {
      userModel.findOne = originalFindOne;
      userModel.create = originalCreate;
    }
  });

  it("rejects invalid/expired Firebase tokens and blocks unverified email linking", async () => {
    const originalAuth = getAuth();
    const originalVerify = originalAuth.verifyIdToken;
    const originalFindOne = userModel.findOne;

    try {
      // 1. Expired/invalid token -> 401
      originalAuth.verifyIdToken = async () => {
        throw new Error("Firebase ID token has expired");
      };
      const expiredRes = createMockRes();
      await loginController({ body: { token: "expired_tok" } }, expiredRes);
      assert.equal(expiredRes.statusCode, 401);

      // 2. Unverified email trying to link to an existing local user -> 403
      originalAuth.verifyIdToken = async () => ({
        uid: "attacker_uid",
        email: "victim@example.com",
        email_verified: false,
      });
      userModel.findOne = async () => ({
        _id: "usr_victim",
        email: "victim@example.com",
        firebaseUid: undefined,
      });
      const hijackRes = createMockRes();
      await loginController({ body: { token: "unverified_tok" } }, hijackRes);
      assert.equal(hijackRes.statusCode, 403);
    } finally {
      originalAuth.verifyIdToken = originalVerify;
      userModel.findOne = originalFindOne;
    }
  });

  it("verifies protect middleware, /me, and /logout cookie clearing", async () => {
    const originalFindById = userModel.findById;
    const originalSecret = config.JWT_SECRET;
    try {
      config.JWT_SECRET = "test_jwt_secret_for_auth_suite";
      const mockUser = { _id: "usr_me_1", name: "Me User", email: "me@example.com" };

      userModel.findById = () => ({
        select: async () => mockUser,
      });

      // 1. Missing token -> 401
      const noTokenRes = createMockRes();
      let nextCalled = false;
      await protect({ cookies: {}, headers: {} }, noTokenRes, () => {
        nextCalled = true;
      });
      assert.equal(noTokenRes.statusCode, 401);
      assert.equal(nextCalled, false);

      // 2. Invalid JWT -> 401
      const badJwtRes = createMockRes();
      await protect(
        { cookies: { token: "invalid.jwt.value" }, headers: {} },
        badJwtRes,
        () => {
          nextCalled = true;
        },
      );
      assert.equal(badJwtRes.statusCode, 401);
      assert.equal(nextCalled, false);

      // 3. Valid cookie JWT -> req.user populated + meController returns 200
      const validJwt = jwt.sign({ userId: mockUser._id }, config.JWT_SECRET, {
        expiresIn: "1h",
      });
      const req = { cookies: { token: validJwt }, headers: {} };
      const validRes = createMockRes();
      await protect(req, validRes, () => {
        nextCalled = true;
      });
      assert.equal(nextCalled, true);
      assert.equal(req.user._id, mockUser._id);

      const meRes = createMockRes();
      await meController(req, meRes);
      assert.equal(meRes.statusCode, 200);
      assert.equal(meRes.body.email, "me@example.com");

      // 4. Logout clears cookie
      const logoutRes = createMockRes();
      await logoutController({}, logoutRes);
      assert.equal(logoutRes.statusCode, 200);
      assert.ok(logoutRes.clearedCookies.token, "Must clear token cookie on logout");
    } finally {
      userModel.findById = originalFindById;
      config.JWT_SECRET = originalSecret;
    }
  });
});
