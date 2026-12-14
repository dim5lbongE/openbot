'use strict';

const {randomBytes} = require('node:crypto');

// Discovery never writes configuration or grants permissions. Only the protected
// setup view can see the first matching sender. Tokens and chat text stay out.
function createSetup(env, clock = Date.now) {
  let pending;
  function observe({op,t,d}) {
    if (!pending || pending.result || clock() >= pending.expires ||
        op !== 0 || t !== 'MESSAGE_CREATE' || d.isChannelChatroom !== false ||
        typeof d.content !== 'string' || d.content.trim() !== pending.command ||
        typeof d.botGroupKey !== 'string' || !d.botGroupKey ||
        typeof d.botUserKey !== 'string' || !d.botUserKey ||
        (env.ALLOWED_ROOM && env.ALLOWED_ROOM !== d.botGroupKey)) return false;
    pending.result = {ALLOWED_ROOM:d.botGroupKey, ADMIN_USER:d.botUserKey};
    return true;
  }
  function status() {
    const missing=['BOT_TOKEN','WEBHOOK_SECRET','ALLOWED_ROOM','ADMIN_USER'].filter(k=>!env[k]);
    if (!env.BOT_TOKEN || !env.WEBHOOK_SECRET || (env.ALLOWED_ROOM && env.ADMIN_USER)) {
      return {missing};
    }
    if (!pending || clock() >= pending.expires) {
      pending={command:'!연결 '+randomBytes(12).toString('hex'),expires:clock()+300000};
    }
    return {missing,...pending};
  }
  return {observe,status};
}
module.exports={createSetup};
