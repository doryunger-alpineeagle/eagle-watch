import React, { lazy, Suspense } from "react";

const DefaultView = lazy(() => import("./views/DefaultView"));

const LoadingView: React.FC = () => (
  <div className="fixed inset-0 bg-black bg-opacity-90 flex items-center justify-center z-100">
    <div className="fixed inset-0 flex items-center justify-center pointer-events-none z-0">
      <img
        src="/img/AE_Logo_White.png"
        alt="Alpine Eagle Logo"
        className="opacity-30 w-full h-full object-contain"
      />
    </div>
  </div>
);

const App: React.FC = () => {
  return (
    <div className="App h-screen">
      <Suspense fallback={<LoadingView />}>
        <DefaultView />
      </Suspense>
    </div>
  );
};

export default App;
