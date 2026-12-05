/* 大学生生活费管家 Service Worker
 * 作用：缓存应用文件，支持离线打开和自动更新缓存。
 *
 * 安全与体验原则：
 * - 只缓存正常（200）响应，404/500 等错误页面绝不写入缓存，
 *   避免错误版本被长期缓存导致离线打开的是错误页。
 * - 缓存写入失败不影响页面正常打开（不产生未处理异常）。
 * - 激活时不强制刷新任何窗口：同源可能有其他应用页面，
 *   本应用页面由页面自身的 controllerchange 逻辑决定何时刷新，
 *   用户有未保存输入时延迟刷新，避免丢失表单内容。
 * - 只清理本应用前缀的旧缓存，不碰同源其他应用的缓存。
 *
 * 版本命名：当前 v2.1.2（v2.1.1 由原 v60 改名），以后按 v2.1.3、v2.1.4… 递进，
 * 功能大改升 v2.2.0；不要再用 v61 这类旧编号，每次发版同步改 CACHE_NAME 后缀。
 */
var CACHE_NAME = "college-life-manager-v2.1.2";
var CACHE_PREFIX = "college-life-manager-";
var APP_SHELL = [
  "./index.html",
  "./styles.css",
  "./app.js",
  "./manifest.json",
  "./icons/icon-192-violet.png",
  "./icons/icon-splash-violet-512.png",
  "./icons/splash-lockup-dark-512.png",
  "./icons/splash-lockup-light-512.png"
];
var INDEX_URL = new URL("./index.html", self.location).href;
var SCOPE_URL = self.registration && self.registration.scope
  ? self.registration.scope
  : new URL("./", self.location).href;

function isCacheableResponse(response) {
  return Boolean(response) && response.status === 200 && response.type === "basic";
}

function putInCache(request, response) {
  /* 缓存写入失败（配额、浏览器限制等）只影响离线能力，
   * 不能让页面打开失败，也不能留下未处理异常。 */
  return caches.open(CACHE_NAME)
    .then(function (cache) {
      return cache.put(request, response);
    })
    .catch(function () {
      return null;
    });
}

/* 安装时预缓存应用入口和图标。单个资源失败不阻断整体安装，
 * 缺失资源会在后续访问时按需补缓存。 */
self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) {
        return Promise.all(APP_SHELL.map(function (url) {
          return cache.add(url).catch(function () {
            return null;
          });
        }));
      })
      .then(function () {
        return self.skipWaiting();
      })
      .catch(function () {
        return self.skipWaiting();
      })
  );
});

/* 激活时只清理本应用前缀的旧版本缓存，不碰同源其他应用的缓存。
 * Cache Storage 按 origin 隔离，不按 SW 作用域隔离：caches.keys()
 * 返回整个源下的全部缓存名；只删 college-life-manager- 前缀的
 * 旧版本，其他前缀一律保留。不强制导航/刷新任何窗口。 */
self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (cacheNames) {
        return Promise.all(
          cacheNames.map(function (cacheName) {
            if (cacheName !== CACHE_NAME && cacheName.indexOf(CACHE_PREFIX) === 0) {
              return caches.delete(cacheName).catch(function () { return false; });
            }
            return null;
          })
        );
      })
      .then(function () {
        return self.clients.claim();
      })
      .catch(function () {
        return null;
      })
  );
});

/* 网络优先加载页面：只有正常响应才更新缓存的首页；
 * 错误响应原样返回给浏览器但不缓存；离线时回退到缓存首页。 */
function handleNavigation(event) {
  event.respondWith(
    fetch(event.request)
      .then(function (response) {
        if (isCacheableResponse(response)) {
          event.waitUntil(putInCache(INDEX_URL, response.clone()));
        }
        return response;
      })
      .catch(function () {
        return caches.match(INDEX_URL).then(function (cached) {
          if (cached) {
            return cached;
          }
          return new Response("离线状态下暂无可用缓存，请联网后重试。", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" }
          });
        });
      })
  );
}

/* 静态资源优先使用缓存，并自动补充缓存。
 * 只处理本应用作用域内的资源，避免把同源其他应用的资源写进本缓存。 */
function handleAsset(event, requestUrl) {
  event.respondWith(
    caches.match(event.request).then(function (cachedResponse) {
      if (cachedResponse) {
        return cachedResponse;
      }
      return fetch(event.request).then(function (response) {
        if (isCacheableResponse(response) &&
            requestUrl.href.indexOf(SCOPE_URL) === 0) {
          event.waitUntil(putInCache(event.request, response.clone()));
        }
        return response;
      });
    }).catch(function () {
      return fetch(event.request);
    })
  );
}

self.addEventListener("fetch", function (event) {
  var request = event.request;
  var requestUrl;
  try {
    requestUrl = new URL(request.url);
  } catch (error) {
    return;
  }

  if (request.method !== "GET" || requestUrl.origin !== self.location.origin) {
    return;
  }

  if (requestUrl.pathname.endsWith("/service-worker.js")) {
    event.respondWith(fetch(request));
    return;
  }

  if (request.mode === "navigate") {
    /* 只接管本应用作用域内的导航，其他同源页面不干预。 */
    if (requestUrl.href.indexOf(SCOPE_URL) !== 0) {
      return;
    }
    handleNavigation(event);
    return;
  }

  handleAsset(event, requestUrl);
});
