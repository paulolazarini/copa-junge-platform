import {readSession} from '../services/auth-session.js';
import {createApostucaEmailClient} from '../services/apostuca-email.js';
import {mountEmailPreferences} from './apostuca-email-preferences.mjs';
mountEmailPreferences({root:document.querySelector('#apostuca-email-preferences'),identity:()=>readSession(globalThis.localStorage,{refresh:false})?.user?.id||null,getClient:()=>createApostucaEmailClient()});
