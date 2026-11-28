import { Suspense, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { Html, OrbitControls, useGLTF } from '@react-three/drei'
import './App.css'

const ASSET_BASE = import.meta.env.BASE_URL
const DRACO_PATH = `${ASSET_BASE}draco/`
const SCENE_URL = `${ASSET_BASE}assets/maan_level.glb`

function MaanLevel() {
  const { scene } = useGLTF(SCENE_URL, DRACO_PATH)
  return <primitive object={scene} dispose={null} />
}

function LoadingScene() {
  return (
    <Html center>
      <div className="loading-scene" dir="rtl">جاري تجهيز المشهد…</div>
    </Html>
  )
}

useGLTF.preload(SCENE_URL, DRACO_PATH)

function App() {
  const controls = useRef(null)
  const [showDetails, setShowDetails] = useState(false)

  const resetView = () => {
    if (!controls.current) return
    controls.current.target.set(0, 4, -7)
    controls.current.object.position.set(38, 78, -68)
    controls.current.update()
  }

  return (
    <main className="experience" dir="rtl">
      <Canvas
        className="scene-canvas"
        camera={{ position: [38, 78, -68], fov: 38, near: 0.1, far: 180 }}
        dpr={[1, 1.5]}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <color attach="background" args={['#cfaa7a']} />
        <fog attach="fog" args={['#cfaa7a', 68, 130]} />
        <ambientLight intensity={1.8} />
        <hemisphereLight skyColor="#fff0d6" groundColor="#6b4936" intensity={1.4} />
        <directionalLight position={[-18, 28, 16]} intensity={3.2} />
        <Suspense fallback={<LoadingScene />}>
          <MaanLevel />
        </Suspense>
        <OrbitControls
          ref={controls}
          makeDefault
          target={[0, 4, -7]}
          enableDamping
          dampingFactor={0.08}
          minDistance={14}
          maxDistance={110}
          maxPolarAngle={Math.PI * 0.49}
        />
      </Canvas>

      <div className="scene-wash" />
      <header className="site-header">
        <a className="wordmark" href="#top" aria-label="درب الأردن">
          <span className="mark"><i /><i /><i /></span>
          <span><b>دَرْب</b><small>حكايات من الأردن</small></span>
        </a>
        <div className="header-center"><span className="pulse" /> مشروع لعبة تعليمية ثلاثية الأبعاد</div>
        <button className="header-action" onClick={() => setShowDetails((value) => !value)}>
          {showDetails ? 'إخفاء التفاصيل' : 'تفاصيل المستوى'}
        </button>
      </header>

      <section className="intro-panel" id="top">
        <div className="kicker"><span /> المستوى ٠١ <span className="kicker-divider">/</span> محافظة معان</div>
        <h1>سرّ الماء<br /><em>في قلب الصحراء</em></h1>
        <p className="lead">من اتساع وادي رم إلى ممرّ السيق، تبدأ حكاية هندسةٍ جعلت الماء طريقًا للحياة.</p>
        <div className="route-line"><span className="route-point active" /><span className="route-connector" /><span className="route-point" /><span className="route-connector" /><span className="route-point" /><span className="route-label">وادي رم — بوابة السيق — حوض الماء</span></div>
        <div className="feature-list">
          <div><span className="feature-index">01</span><span>قيادة في المساحة المفتوحة</span><b>↗</b></div>
          <div><span className="feature-index">02</span><span>ترجّل داخل الممر الأثري</span><b>↗</b></div>
          <div><span className="feature-index">03</span><span>لغز ترسيب وثلاث قنوات</span><b>↗</b></div>
        </div>
        <div className="panel-actions">
          <button className="primary-action" onClick={resetView}>استكشف المشهد <span>↗</span></button>
          <span className="drag-note"><span className="drag-icon">⤢</span> اسحب لتدوير المشهد</span>
        </div>
      </section>

      <aside className={`detail-card ${showDetails ? 'detail-visible' : ''}`} aria-live="polite">
        <button className="detail-close" aria-label="إغلاق التفاصيل" onClick={() => setShowDetails(false)}>×</button>
        <div className="detail-eyebrow">ما الذي يظهر في النموذج؟</div>
        <h2>بيئة معان</h2>
        <p>تكوين فني واحد لرحلة اللعبة بين موقعين في محافظة معان؛ لا يمثل المسافة أو الطريق الحقيقي بينهما.</p>
        <div className="detail-tags"><span>وادي رم</span><span>ممر السيق</span><span>قنوات المياه</span></div>
        <div className="detail-foot"><span className="pulse" /> أصل منخفض المضلعات <b>49 KB</b></div>
      </aside>

      <div className="bottom-meta"><span>WADI RUM</span><i /> <span>MA'AN GOVERNORATE</span><span className="meta-right">اسحب بالماوس أو اللمس للتحريك</span></div>
      <div className="view-compass" aria-hidden="true"><span>N</span><i /></div>
    </main>
  )
}

export default App
