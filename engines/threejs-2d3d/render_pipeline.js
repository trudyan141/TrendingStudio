import * as THREE from 'three';
import {
  BloomEffect,
  BrightnessContrastEffect,
  DepthOfFieldEffect,
  EffectComposer,
  EffectPass,
  HueSaturationEffect,
  RenderPass,
  SMAAEffect,
  SMAAPreset,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';

/**
 * Cinema-Grade HDR Post-Processing Pipeline (HalfFloatType):
 * RenderPass -> N8AO (contact/crevice shadows) -> DepthOfField (Rack Focus / Tilt-Shift)
 * -> Mipmap Bloom (selective HDR glow) -> AgX Tone Mapping -> Color Grade + Vignette -> SMAA.
 */
export function createCinemaRenderPipeline(renderer, scene, camera, { width = 1080, height = 1920 } = {}) {
  // Tone mapping is handled inside ToneMappingEffect (AgX) at the end of the HDR chain
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const composer = new EffectComposer(renderer, {
    frameBufferType: THREE.HalfFloatType,
    multisampling: 0,
  });
  composer.setSize(width, height, false);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  // 1. N8AO — deep tactile crevice & contact ambient occlusion without halos
  let n8aoPass = null;
  try {
    n8aoPass = new N8AOPostPass(scene, camera, width, height);
    n8aoPass.configuration.aoRadius = 1.35;
    n8aoPass.configuration.distanceFalloff = 1.0;
    n8aoPass.configuration.intensity = 2.35;
    n8aoPass.configuration.aoSamples = 16;
    n8aoPass.configuration.denoiseSamples = 8;
    n8aoPass.configuration.denoiseRadius = 8;
    n8aoPass.configuration.halfRes = false;
    n8aoPass.configuration.color = new THREE.Color('#08101e');
    composer.addPass(n8aoPass);
  } catch (err) {
    console.warn('[render_pipeline] N8AO disabled:', err?.message || err);
  }

  // 2. Dynamic Rack-Focus / Diorama Depth of Field (world units in postprocessing v6.39+)
  const dofEffect = new DepthOfFieldEffect(camera, {
    focusDistance: 8.5,
    focusRange: 7.5,
    bokehScale: 1.85,
    resolutionScale: 0.75,
  });

  // 3. Selective HDR Mipmap Bloom (threshold > 1.28 so ONLY true HDR emissives glow — never sky or white walls!)
  const bloomEffect = new BloomEffect({
    mipmapBlur: true,
    luminanceThreshold: 1.28,
    luminanceSmoothing: 0.24,
    intensity: 0.5,
    radius: 0.64,
  });

  // 4. Filmic AgX Tone Mapping + Rich Cinema Color Grade + Vignette
  const toneMappingEffect = new ToneMappingEffect({
    mode: ToneMappingMode.AGX,
  });
  const hueSatEffect = new HueSaturationEffect({
    hue: 0,
    saturation: 0.14,
  });
  const brightContrastEffect = new BrightnessContrastEffect({
    brightness: -0.02,
    contrast: 0.13,
  });
  const vignetteEffect = new VignetteEffect({
    eskil: false,
    offset: 0.24,
    darkness: 0.44,
  });

  // 5. Subpixel Morphological Anti-Aliasing (ULTRA for offline video quality)
  const smaaEffect = new SMAAEffect({
    preset: SMAAPreset.ULTRA,
  });

  const mainEffectsPass = new EffectPass(
    camera,
    dofEffect,
    bloomEffect,
    toneMappingEffect,
    hueSatEffect,
    brightContrastEffect,
    vignetteEffect,
    smaaEffect
  );
  composer.addPass(mainEffectsPass);

  let enabled = true;

  function setFocus(worldDistance, { range = 6.5, bokehScale = 1.8 } = {}) {
    if (!dofEffect) return;
    dofEffect.cocMaterial.focusDistance = Math.max(0.4, worldDistance);
    dofEffect.cocMaterial.focusRange = Math.max(0.8, range);
    dofEffect.bokehScale = Math.max(0, bokehScale);
  }

  function setGrade({
    bloomIntensity = null,
    bloomThreshold = null,
    saturation = null,
    contrast = null,
    brightness = null,
    vignetteDarkness = null,
    aoIntensity = null,
  } = {}) {
    if (bloomIntensity !== null) bloomEffect.intensity = bloomIntensity;
    if (bloomThreshold !== null) bloomEffect.luminanceMaterial.threshold = bloomThreshold;
    if (saturation !== null) hueSatEffect.saturation = saturation;
    if (contrast !== null) brightContrastEffect.contrast = contrast;
    if (brightness !== null) brightContrastEffect.brightness = brightness;
    if (vignetteDarkness !== null) vignetteEffect.darkness = vignetteDarkness;
    if (aoIntensity !== null && n8aoPass) n8aoPass.configuration.intensity = aoIntensity;
  }

  function render() {
    if (!enabled) {
      renderer.render(scene, camera);
      return;
    }
    try {
      composer.render();
    } catch (err) {
      console.error('[render_pipeline] composer.render fallback:', err?.message || err);
      enabled = false;
      renderer.toneMapping = THREE.AgXToneMapping;
      renderer.render(scene, camera);
    }
  }

  return {
    composer,
    n8aoPass,
    dofEffect,
    bloomEffect,
    setFocus,
    setGrade,
    render,
    setEnabled(v) {
      enabled = Boolean(v);
    },
  };
}
