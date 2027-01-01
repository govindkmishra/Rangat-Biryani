import { render } from 'preact';
import { Admin } from './Admin.jsx';
import { httpTransport } from '../src/lib.js';
import { webPlatform, sw } from '../src/platform.js';
const api = httpTransport(), platform = { ...webPlatform(), biz: {} };
api('GET', '/shop').then((s) => { platform.biz = s.settings.business; }).catch(() => {});
render(<Admin api={api} platform={platform} />, document.getElementById('app'));
sw();
