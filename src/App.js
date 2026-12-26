// src/App.jsx
import { BrowserRouter as Router, Routes, Route, Navigate, Outlet } from "react-router-dom";
import { 
  routes, 
  routesAdmin, 
  routesInkAdmin, 
  routesLunchOrderAdmin, 
  routesSuggest, 
  routesProductionAdmin, 
  routesCalculateSalaryAdmin,
  routesFormAdmin,
  routesProject,
  routesIncident,
  routesHrm,
  routesHrmAdmin,
  routesMesAdmin,
  routesKCSAdmin,
  routesOQCAdmin,
  routesConsolidateAdmin,
  routesRequest,
  routesRequestAdmin,
} from "./routes";
import { APP_VERSION } from "./version";

import ScrollToTop from "./components/ScrollToTop";

import ProtecteRouterLogin from "./routing/ProtecteRouterLogin";
import { useDispatch, useSelector } from "react-redux";
import { userSelector } from "./redux/selectors";
import { Suspense, useEffect, useRef, useState } from "react";
import Spinner from "react-bootstrap/Spinner";
import Login from "~/pages/Login";
import config from "./config";

// NEW: guard theo module
import RequireModule from "./routing/RequireModule";
import { reloadPermissions } from "./redux/slices/authSlice";

import usePresencePing from "./hooks/usePresencePing";

import usePageView from "./hooks/usePageView";
import MODULEID from "./contants/modules";
import HomeMain from "./pages/HomeMain";
import lazyPage from "./utils/lazyPage";

// Layout từng module — tải theo nhu cầu để không nhồi code của mọi module vào file JS chính
const DefaultLayoutTrashWeight = lazyPage(() => import("./layouts/DefaultLayout"));
const DefaultLayoutAdmin = lazyPage(() => import("./layoutsAdmin/DefaultLayoutAdmin"));
const DefaultLayoutAdminInk = lazyPage(() => import("./layoutsInkWeighAdmin/DefaultLayoutAdmin"));
const DefaultLayoutAdminSuggest = lazyPage(() => import("./layoutSuggestionAdmin/DefaultLayoutAdmin"));

const DefaultLayoutSuggest = lazyPage(() => import("./layoutsSuggestion/DefaultLayout"));

const DefaultLayoutCalculateSalary = lazyPage(() => import("./layoutCalculateSalary/DefaultLayout"));

const DefaultLayoutLunchOrder = lazyPage(() => import("./layoutsLunchOrder/DefaultLayout"));
const DefaultLayoutAdminLunchOrder = lazyPage(() => import("./layoutsLuchOrderAdmin/DefaultLayoutAdmin"));

const DefaultLayoutAdminProduction = lazyPage(() => import("./layoutsProductionAdmin/DefaultLayoutAdmin"));

const DefaultLayoutAdminCalculateSalary = lazyPage(() => import("./layoutCalculateSalaryAdmin/DefaultLayoutAdmin"));

const DefaultLayoutAdminForm = lazyPage(() => import("./layoutsFormAdmin/DefaultLayoutAdmin"));

// Module 3 — Quản lý dự án (1 layout cho nhân viên + quản trị, như module 18). Hình ảnh drawer (module 7) có layout riêng.
const DefaultLayoutProject = lazyPage(() => import("./layoutsProject/DefaultLayout"));
// Module 19 — Quản lý sự cố (1 layout cho người báo + người xử lý + quản trị)
const DefaultLayoutIncident = lazyPage(() => import("./layoutsIncident/DefaultLayout"));
// Module 20 — Nhân sự (HRM): tăng ca (1 layout cho người lập + người duyệt + quản trị)
const DefaultLayoutHrm = lazyPage(() => import("./layoutsHrm/DefaultLayout"));
const DefaultLayoutHrmAdmin = lazyPage(() => import("./layoutsHrm/DefaultLayoutAdmin"));
const DefaultLayoutImageCaddi = lazyPage(() => import("./layoutsImageCaddi/DefaultLayout"));

const DefaultLayoutBMI = lazyPage(() => import("./layoutsBMI/DefaultLayout"));

const DefaultLayoutInkCovPerOnFilm = lazyPage(() => import("./layoutsInkCovPerOnFilm/DefaultLayout"));

const DefaultLayoutQualityInspectionOQC = lazyPage(() => import("./layoutQualityInspectionOQC/DefaultLayout"));
const DefaultLayoutAdminQualityInspectionOQC = lazyPage(() => import("./layoutQualityInspectionOQCAdmin/DefaultLayoutAdmin"));

const DefaultLayoutQualityInspectionKCS = lazyPage(() => import("./layoutQualityInspectionKCS/DefaultLayout"));
const DefaultLayoutAdminQualityInspectionKCS = lazyPage(() => import("./layoutQualityInspectionKCSAdmin/DefaultLayoutAdmin"));

const DefaultLayoutConsolidate = lazyPage(() => import("./layoutConsolidate/DefaultLayout"));
const DefaultLayoutAdminConsolidate = lazyPage(() => import("./layoutConsolidateAdmin/DefaultLayoutAdmin"));

const DefaultLayoutForm = lazyPage(() => import("./layoutsForm/DefaultLayout"));

const DefaultLayoutAdminMES = lazyPage(() => import("./layoutsMESAdmin/DefaultLayoutAdmin"));

const DefaultLayoutCapMoney = lazyPage(() => import("./layoutCapMoney/DefaultLayout"));

const DefaultLayoutRequest = lazyPage(() => import("./layoutsRequest/DefaultLayout"));
// module 18: mở web lên → nhắc đề xuất lưu tạm đã tới ngày gửi (mọi trang)
const DraftDueReminder = lazyPage(() => import("./pagesRequest/DraftDueReminder"));

function PageLoading() {
  return (
    <div className="min-h-screen grid place-items-center">
      <Spinner animation="border" variant="info" />
    </div>
  );
}

function AppRoutes({ user }) {
  
  const isLoggedIn = !!user?.login?.currentUser;
  const userModules = user?.login?.permissions?.modules || [];

  usePresencePing(isLoggedIn);
  usePageView(isLoggedIn); 

  const hasModule = (moduleId) => {
    return userModules.some(m => m.moduleId === moduleId);
  };

  const dispatch = useDispatch();

  const lastPermReloadRef = useRef(0);

  useEffect(() => {
    // focus và visibilitychange thường bắn cùng lúc khi quay lại app → gộp, tối đa 1 lần / 30s
    const reload = () => {
      if (!isLoggedIn) return;
      const now = Date.now();
      if (now - lastPermReloadRef.current < 30000) return;
      lastPermReloadRef.current = now;
      dispatch(reloadPermissions());
    };
    const onFocus = () => reload();
    const onVis = () => {
      if (document.visibilityState === "visible") reload();
    };

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVis);

    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [dispatch, isLoggedIn]);

  return (
    <Suspense fallback={<PageLoading />}>
      <Routes>
        {/* Login */}
        <Route
          path={config.routes.login}
          element={
            user?.login?.currentUser
              ? <Navigate to={config.routes.homeMain} replace state={{ from: 'login' }} />
              : <Login />
          }
        />

        {/* Public / Logged-in routes (mặc định) */}
        {routes.map((route, index) => (
          <Route
            element={route.login ? <ProtecteRouterLogin /> : <Outlet />}
            key={index}
          >
            <Route
              path={route.addId ? `${route.path}/:id` : route.path}
              element={
                route.isLogin
                  ? <route.component />
                  : !route.isLogin && !route.login
                    ? ( 
                        route.module === 'suggestion' ? (
                          <DefaultLayoutSuggest>
                            <route.component />
                          </DefaultLayoutSuggest>
                        ) : route.module === 'bieumaunoibo' ? (
                          <DefaultLayoutForm>
                            <route.component />
                          </DefaultLayoutForm>
                        ) :
                        <route.component />
                      ) 
                    : route.module === 'bieumaunoibo' ? (
                      <DefaultLayoutForm>
                        <route.component />
                      </DefaultLayoutForm>
                    ) : route.module === 'datcom' ? (
                      <DefaultLayoutLunchOrder>
                        <route.component />
                      </DefaultLayoutLunchOrder>
                    ) : route.module === 'imageCaddi' ? (
                      <DefaultLayoutImageCaddi>
                        <route.component />
                      </DefaultLayoutImageCaddi>
                    ) : route.module === 'bmi' ? (
                      <DefaultLayoutBMI>
                        <route.component />
                      </DefaultLayoutBMI>
                    ) : route.module === 'tinhluong' ? (
                      <DefaultLayoutCalculateSalary>
                        <route.component />
                      </DefaultLayoutCalculateSalary>
                    ) : route.module === 'inkCovPerOnFilm' ? (
                      <DefaultLayoutInkCovPerOnFilm>
                        <route.component />
                      </DefaultLayoutInkCovPerOnFilm>
                    ) : route.module === 'qualityInspectionOQC' ? (
                      <DefaultLayoutQualityInspectionOQC>
                        <route.component />
                      </DefaultLayoutQualityInspectionOQC>
                    ) : route.module === 'qualityInspectionKCS' ? (
                      <DefaultLayoutQualityInspectionKCS>
                        <route.component />
                      </DefaultLayoutQualityInspectionKCS>
                    ) : route.module === 'consolidate' ? (
                      <DefaultLayoutConsolidate>
                        <route.component />
                      </DefaultLayoutConsolidate>
                    ) : route.module === 'capmoney' ? (
                      <DefaultLayoutCapMoney>
                        <route.component />
                      </DefaultLayoutCapMoney>
                    ) : (
                      <DefaultLayoutTrashWeight>
                        <route.component />
                      </DefaultLayoutTrashWeight>
                    )
              }
            />
          </Route>
        ))}


        <Route path="/admin" element={<Navigate to={config.routes.homeMain} replace />} />

        {/* ====== ADMIN CÂN RÁC (module waste-weigh, chỉ admin) ====== */}
        <Route
          element={
            <RequireModule
              moduleKey="canrac"
              fallbackName="Quản lý cân rác"   // nếu cần, đúng chính tả bạn lưu
              needRoles={["admin"]}
            />
          }
        >
            {routesAdmin.map((route, index) => (
              <Route
                key={index}
                path={route.addId ? `${route.path}/:id` : route.path}
                element={
                  hasModule(MODULEID.CANRAC) ? (
                    <DefaultLayoutAdmin>
                      <route.component />
                    </DefaultLayoutAdmin>
                  ) : (
                    <Navigate to={config.routes.homeMain} replace />
                  )
                }
              />
            ))}
        </Route>

        {/* ====== ADMIN CÂN MỰC (module ink-weigh, chỉ admin) ====== */}
        <Route
          element={
            <RequireModule
              moduleKey="canmuc"
              fallbackName="Quản lý cân mực"
              needRoles={["admin"]}
            />
          }
        >
          {routesInkAdmin.map((route, index) => (
            <Route
              key={index}
              path={route.addId ? `${route.path}/:id` : route.path}
              element={
                <DefaultLayoutAdminInk>
                  <route.component />
                </DefaultLayoutAdminInk>
              }
            />
          ))}
        </Route>

        {/* ====== ADMIN HÒM THƯ GÓP Ý (module suggest-box, chỉ admin) ====== */}
        <Route
          element={
            <RequireModule
              moduleKey="homthu"
              fallbackName="Hòm thư góp ý"
              needRoles={["admin"]}
            />
          }
        >
          {routesSuggest.map((route, index) => (
            <Route
              key={index}
              path={route.addId ? `${route.path}/:id` : route.path}
              element={
                <DefaultLayoutAdminSuggest>
                  <route.component />
                </DefaultLayoutAdminSuggest>
              }
            />
          ))}
        </Route>
        

        {/* ====== ADMIN ĐẶT CƠM (module lunch-order, chỉ admin) ====== */}
        <Route
          element={
            <RequireModule
              moduleKey="datcom"
              fallbackName="Đặt cơm"
              needRoles={["admin"]}
            />
          }
        >
          {routesLunchOrderAdmin.map((route, index) => (
            <Route
              key={index}
              path={route.addId ? `${route.path}/:id` : route.path}
              element={
                <DefaultLayoutAdminLunchOrder>
                  <route.component />
                </DefaultLayoutAdminLunchOrder>
              }
            />
          ))}
        </Route>

        
        {/* ====== ADMIN SẢN XUẤT (module sanxuat, chỉ admin) ====== */}
        <Route
          element={
            <RequireModule
              moduleKey="sanxuat"
              fallbackName="Quản lý sản xuất"
              needRoles={["admin"]}
            />
          }
        >
          {routesProductionAdmin.map((route, index) => (
            <Route
              key={index}
              path={route.addId ? `${route.path}/:id` : route.path}
              element={
                <DefaultLayoutAdminProduction>
                  <route.component />
                </DefaultLayoutAdminProduction>
              }
            />
          ))}
        </Route>
        
        {/* ====== ADMIN TÍNH LƯƠNG (module tinhluong, chỉ admin) ====== */}
        <Route
          element={
            <RequireModule
              moduleKey="tinhluong"
              fallbackName="Xem bảng lương"
              needRoles={["admin"]}
            />
          }
        >
          {routesCalculateSalaryAdmin.map((route, index) => (
            <Route
              key={index}
              path={route.addId ? `${route.path}/:id` : route.path}
              element={
                <DefaultLayoutAdminCalculateSalary>
                  <route.component />
                </DefaultLayoutAdminCalculateSalary>
              }
            />
          ))}
        </Route>
        
        {/* ====== ADMIN TẠO FORM (module bieumaunoibo, chỉ admin) ====== */}
        <Route
          element={
            <RequireModule
              moduleKey="bieumaunoibo"
              fallbackName="Biểu mẫu nội bộ"
              needRoles={["admin"]}
            />
          }
        >
          {routesFormAdmin.map((route, index) => (
            <Route
              key={index}
              path={route.addId ? `${route.path}/:id` : route.path}
              element={
                <DefaultLayoutAdminForm>
                  <route.component />
                </DefaultLayoutAdminForm>
              }
            />
          ))}
        </Route>

        
        {/* ====== MODULE 3 — QUẢN LÝ DỰ ÁN (user + admin, 1 layout route chung; trang tự phân quyền theo vai trò trong dự án) ====== */}
        <Route
          element={
            <RequireModule
              moduleKey="qlcongviec"
              fallbackName="Quản lý dự án"
              needRoles={["user", "admin"]}
            />
          }
        >
          <Route element={<DefaultLayoutProject><Outlet /></DefaultLayoutProject>}>
            {routesProject.map((route) => (
              <Route key={route.path} path={route.path} element={<route.component />} />
            ))}
          </Route>
        </Route>

        {/* ====== MODULE 19 — QUẢN LÝ SỰ CỐ (user + admin; người xử lý = thành viên nhóm xử lý, trang tự phân quyền) ====== */}
        <Route
          element={
            <RequireModule
              moduleKey="suco"
              fallbackName="Quản lý sự cố"
              needRoles={["user", "admin"]}
            />
          }
        >
          <Route element={<DefaultLayoutIncident><Outlet /></DefaultLayoutIncident>}>
            {routesIncident.map((route) => (
              <Route key={route.path} path={route.path} element={<route.component />} />
            ))}
          </Route>
        </Route>

        {/* ====== MODULE 20 — NHÂN SỰ (HRM): TĂNG CA — giao diện nhân viên (user + admin; trang tự phân quyền theo người duyệt) ====== */}
        <Route
          element={
            <RequireModule
              moduleKey="hrm"
              fallbackName="Nhân sự (HRM)"
              needRoles={["user", "admin"]}
            />
          }
        >
          <Route element={<DefaultLayoutHrm><Outlet /></DefaultLayoutHrm>}>
            {routesHrm.map((route) => (
              <Route key={route.path} path={route.path} element={<route.component />} />
            ))}
          </Route>
        </Route>

        {/* ====== MODULE 20 — NHÂN SỰ (HRM): TRANG QUẢN TRỊ (CHỈ admin module 20; API cũng chặn bằng moduleAdmin) ====== */}
        <Route
          element={
            <RequireModule
              moduleKey="hrm"
              fallbackName="Nhân sự (HRM)"
              needRoles={["admin"]}
            />
          }
        >
          <Route element={<DefaultLayoutHrmAdmin><Outlet /></DefaultLayoutHrmAdmin>}>
            {routesHrmAdmin.map((route) => (
              <Route key={route.path} path={route.path} element={<route.component />} />
            ))}
          </Route>
        </Route>
        
        {/* ====== ADMIN OQC (module oqc, chỉ admin) ====== */}
        <Route
          element={
            <RequireModule
              moduleKey="quality-inspection-oqc"
              fallbackName="OQC - Kiểm tra chất lượng đầu ra"
              needRoles={["admin"]}
            />
          }
        >
          {routesOQCAdmin.map((route, index) => (
            <Route
              key={index}
              path={route.addId ? `${route.path}/:id` : route.path}
              element={
                <DefaultLayoutAdminQualityInspectionOQC>
                  <route.component />
                </DefaultLayoutAdminQualityInspectionOQC>
              }
            />
          ))}
        </Route>
        
        {/* ====== ADMIN KCS (module kcs, chỉ admin) ====== */}
        <Route
          element={
            <RequireModule
              moduleKey="quality-inspection-kcs"
              fallbackName="KCS - Kiểm tra chất lượng tại chuyền"
              needRoles={["admin"]}
            />
          }
        >
          {routesKCSAdmin.map((route, index) => (
            <Route
              key={index}
              path={route.addId ? `${route.path}/:id` : route.path}
              element={
                <DefaultLayoutAdminQualityInspectionKCS>
                  <route.component />
                </DefaultLayoutAdminQualityInspectionKCS>
              }
            />
          ))}
        </Route>
        
        {/* ====== ADMIN GOM HANG (module gom hang, chỉ admin) ====== */}
        <Route
          element={
            <RequireModule
              moduleKey="consolidate"
              fallbackName="Gom hàng"
              needRoles={["admin"]}
            />
          }
        >
          {routesConsolidateAdmin.map((route, index) => (
            <Route
              key={index}
              path={route.addId ? `${route.path}/:id` : route.path}
              element={
                <DefaultLayoutAdminConsolidate>
                  <route.component />
                </DefaultLayoutAdminConsolidate>
              }
            />
          ))}
        </Route>
        
        {/* ====== MODULE 18 — QUẢN LÝ YÊU CẦU (user + admin, 1 layout route chung) ====== */}
        <Route
          element={
            <RequireModule
              moduleKey="yeucau"
              fallbackName="Quản lý đề xuất"
              needRoles={["user", "admin"]}
            />
          }
        >
          <Route element={<DefaultLayoutRequest><Outlet /></DefaultLayoutRequest>}>
            {routesRequest.map((route, index) => (
              <Route
                key={`rq${index}`}
                path={route.addId ? `${route.path}/:id` : route.path}
                element={<route.component />}
              />
            ))}
            <Route
              element={
                <RequireModule
                  moduleKey="yeucau"
                  fallbackName="Quản lý đề xuất"
                  needRoles={["admin"]}
                />
              }
            >
              {routesRequestAdmin.map((route, index) => (
                <Route
                  key={`rqa${index}`}
                  path={route.addId ? `${route.path}/:id` : route.path}
                  element={<route.component />}
                />
              ))}
            </Route>
          </Route>
        </Route>

        {/* ====== ADMIN MES (module mes, chỉ admin) ====== */}
        <Route
          element={
            <RequireModule
              moduleKey="mes"
              fallbackName="MES"
              needRoles={["admin"]}
            />
          }
        >
          {routesMesAdmin.map((route, index) => (
            <Route
              key={index}
              path={route.addId ? `${route.path}/:id` : route.path}
              element={
                <DefaultLayoutAdminMES>
                  <route.component />
                </DefaultLayoutAdminMES>
              }
            />
          ))}
        </Route>
      </Routes>
      {/* nhắc đề xuất lưu tạm tới ngày gửi — Suspense riêng: tải lười không làm hiện màn hình chờ của cả trang */}
      {isLoggedIn && hasModule(MODULEID.YEUCAU) && user?.login?.currentUser?.hasChangedPassword !== false && (
        <Suspense fallback={null}>
          <DraftDueReminder userId={user.login.currentUser.userID} />
        </Suspense>
      )}
    </Suspense>
  );
}

function App() {
  const tmp = useSelector(userSelector);
  const [user, setUser] = useState(tmp);
  useEffect(() => setUser(tmp), [tmp]);

  useEffect(() => {
    const oldVersion = localStorage.getItem("app_version");

    if (oldVersion && oldVersion !== APP_VERSION) {
      console.log("🔄 Có version mới → reload");
      window.location.reload(true);
    }

    localStorage.setItem("app_version", APP_VERSION);
  }, []);

  return (
    <Router>
      <ScrollToTop />
      <AppRoutes user={user} />
    </Router>
  );
}

export default App;
