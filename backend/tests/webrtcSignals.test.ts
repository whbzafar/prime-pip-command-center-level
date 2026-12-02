import { describe, expect, it } from 'vitest';
import { localCallSignals } from '../../server/webrtcSignals.js';

describe('localCallSignals', () => {
  it('normalizes local fallback offers, answers, and both peers’ ICE candidates', () => {
    const offer = { type: 'offer', sdp: 'offer-sdp' };
    const answer = { type: 'answer', sdp: 'answer-sdp' };
    const callerCandidate = { candidate: 'caller-candidate' };
    const receiverCandidate = { candidate: 'receiver-candidate' };

    expect(localCallSignals({
      callId: 'call-1',
      offer,
      answer,
      callerCandidates: [callerCandidate],
      receiverCandidates: [receiverCandidate],
    })).toEqual([
      { id: 'call-1:offer', signal_type: 'OFFER', payload: offer },
      { id: 'call-1:answer', signal_type: 'ANSWER', payload: answer },
      { id: 'call-1:caller:0', signal_type: 'CANDIDATE', payload: { candidate: callerCandidate, isCaller: true } },
      { id: 'call-1:receiver:0', signal_type: 'CANDIDATE', payload: { candidate: receiverCandidate, isCaller: false } },
    ]);
  });

  it('does not emit signals for an empty session', () => {
    expect(localCallSignals({ callId: 'call-2' })).toEqual([]);
  });
});
