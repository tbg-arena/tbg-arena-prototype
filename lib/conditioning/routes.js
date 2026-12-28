// 컨디셔닝 API: 내가 한 운동 보기 (적기 · 고치기는 training/routes.js — 복싱 라운드와 한 번에 저장)
require('./migrate');
const { route } = require('../core/router');
const { send } = require('../core/http');
const { viewOf } = require('./model');

// 회원: 내 컨디셔닝 기록 · 최고 기록 · 이번 주 운동량
route('GET', '/api/conditioning', 'member', async (req, res, { me }) => {
  send(res, 200, viewOf(me.id));
});
