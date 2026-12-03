import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scanServiceError} from '../lib/data/scan-errors.ts';
test('AI failures distinguish configuration, credits, privacy routing and transient service errors',()=>{
 assert.match(scanServiceError(401),/key was rejected/);
 assert.match(scanServiceError(402),/spending limit/);
 assert.match(scanServiceError(403),/access policy/);
 assert.match(scanServiceError(404),/privacy policy/);
 assert.match(scanServiceError(429),/Wait a minute/);
 assert.match(scanServiceError(400),/AI-REQUEST/);
 assert.match(scanServiceError(503),/AI-SERVICE/);
});
