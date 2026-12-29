// 닉네임 API (회원): 처음 정하기(무료) · 변경권으로 바꾸기(코인). 코치가 바꾸는 것은 members/routes.js
// 닉네임이 없는 회원은 이 API 와 로그아웃만 쓸 수 있다 (core/router.js)
const { route } = require('../core/router');
const { addMeta } = require('../core/meta');
const { save } = require('../core/db');
const { send, fail } = require('../core/http');
const { viewFor } = require('../fighter/model');
const { coinsFor } = require('../shop/model');
const { NICK, readNick } = require('./model');

addMeta({ nickname: NICK });

// { nickname, buy? } — 이미 있으면 buy: true 일 때만 코인을 쓰고 바꾼다 (첫 설정을 두 번 보내도 코인이 안 나가게)
route('POST', '/api/me/nickname', 'member', async (req, res, { me, body }) => {
  if (me.nickname && body.buy !== true) return fail(res, 409, '이미 닉네임을 정했어요. 바꾸려면 상점에서 변경권을 사 주세요.');
  const { nickname, error } = readNick(body.nickname, me);
  if (error) return fail(res, 400, error);
  if (me.nickname) {
    if (nickname === me.nickname) return fail(res, 400, '지금 쓰고 있는 닉네임이에요.');
    if (coinsFor(me, viewFor(me)) < NICK.price) return fail(res, 400, '코인이 부족해요.');
    me.coins = (me.coins || 0) - NICK.price;
  }
  me.nickname = nickname;
  save(); send(res, 200, { nickname });
});
