/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-b1bafff1'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "pwa-maskable-512x512.png",
    "revision": "e127e5979ac7a5a242829f047d67c2f5"
  }, {
    "url": "pwa-512x512.png",
    "revision": "9043aa19fd88b6a6369ce97904371037"
  }, {
    "url": "pwa-192x192.png",
    "revision": "1416afe6e91d4dad086f6c82f2b01637"
  }, {
    "url": "index.html",
    "revision": "712dfa60c5711784e210e380dd8bce77"
  }, {
    "url": "icon.svg",
    "revision": "016e9910fce0ca3a1e87c59f4745b354"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "82c7e97c36b2d8d2b2c7a362f6f14fbd"
  }, {
    "url": "src/assets/images/ui_video_player_1796461057000.jpg",
    "revision": "b915cb515815edfeda0a5eb6962d3ce3"
  }, {
    "url": "src/assets/images/ui_tunnel_modal_1796461054435.jpg",
    "revision": "f9dd2ae3c2c1126ac8be002f52e8a5b9"
  }, {
    "url": "src/assets/images/ui_spotlight_search_1796461057381.jpg",
    "revision": "0ef734cf0ccea6a210a4401991cd30b5"
  }, {
    "url": "src/assets/images/ui_home_carousel_1796461054802.jpg",
    "revision": "376f551d954e00d31aaf9c8ec420d90a"
  }, {
    "url": "src/assets/images/ui_detail_episodes_1796461056447.jpg",
    "revision": "a8a694b7493fbae48d6b71e299cb11ba"
  }, {
    "url": "src/assets/images/promo_tunnel_access_1796463209178.jpg",
    "revision": "9996194aa5a80fccc16c5913a36507ec"
  }, {
    "url": "src/assets/images/promo_search_mobile_1796463212467.jpg",
    "revision": "7ae0f7bd60e76e8bad925cc20a9dc380"
  }, {
    "url": "src/assets/images/promo_hero_showcase_1796463207676.jpg",
    "revision": "3e83b0106882ca6d77cc2837d0281634"
  }, {
    "url": "src/assets/images/promo_cinema_player_1796463212480.jpg",
    "revision": "eb370ae17f586ca46653f9b984fb7a61"
  }, {
    "url": "src/assets/images/promo_anime_series_1796463211942.jpg",
    "revision": "359fc1b49563f878b1d861e98384dbb2"
  }, {
    "url": "src/assets/images/cineglass_poster_fallback_1796438086924.jpg",
    "revision": "7e3e9e69c7e8eb545e5e1425718963fd"
  }, {
    "url": "src/assets/images/cineglass_hero_backdrop_1796438085924.jpg",
    "revision": "d27be16327fafa0e0bab2b4933f22b8b"
  }, {
    "url": "assets/workbox-window.prod.es5-Bd17z0YL.js",
    "revision": null
  }, {
    "url": "assets/index-ygUI8FS8.js",
    "revision": null
  }, {
    "url": "assets/index-CPRYb19Y.css",
    "revision": null
  }, {
    "url": "assets/aistudio/image_c358795f.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_afefd82a.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_42c132d7.png",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "82c7e97c36b2d8d2b2c7a362f6f14fbd"
  }, {
    "url": "icon.svg",
    "revision": "016e9910fce0ca3a1e87c59f4745b354"
  }, {
    "url": "pwa-192x192.png",
    "revision": "1416afe6e91d4dad086f6c82f2b01637"
  }, {
    "url": "pwa-512x512.png",
    "revision": "9043aa19fd88b6a6369ce97904371037"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "e127e5979ac7a5a242829f047d67c2f5"
  }, {
    "url": "manifest.webmanifest",
    "revision": "8dec5c423ad70ff7b01be2d8b5eb56ca"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html"), {
    denylist: [/^\/api\//]
  }));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/static\.tvmaze\.com\/.*/i, new workbox.StaleWhileRevalidate({
    "cacheName": "tvmaze-posters-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 120,
      maxAgeSeconds: 604800
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
