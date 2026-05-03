import base64
import json
import logging
import traceback

import numpy as np
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST

logger = logging.getLogger(__name__)

# All 7 DeepFace emotions, mapped to our keys
DEEPFACE_EMOTION_MAP = {
    'happy':     'happy',
    'sad':       'sad',
    'angry':     'angry',
    'fear':      'fearful',
    'disgust':   'disgusted',
    'surprise':  'surprised',
    'neutral':   'neutral',
}

# Lazy-load DeepFace to avoid slow startup
_deepface = None

def get_deepface():
    global _deepface
    if _deepface is None:
        from deepface import DeepFace
        _deepface = DeepFace
    return _deepface

@csrf_exempt
@require_POST
def analyze(request):
    """
    Accepts a base64-encoded JPEG frame.
    Returns dominant emotion, all expression scores, and face region.
    """
    try:
        body  = json.loads(request.body)
        b64   = body.get('image', '')
        if not b64:
            return JsonResponse({'error': 'no_image'}, status=400)

        # Decode base64 → numpy array
        img_bytes = base64.b64decode(b64)
        img_array = np.frombuffer(img_bytes, dtype=np.uint8)

        import cv2
        frame = cv2.imdecode(img_array, cv2.IMREAD_COLOR)
        if frame is None:
            return JsonResponse({'error': 'decode_failed'}, status=400)

        DeepFace = get_deepface()
        results  = DeepFace.analyze(
            img_path      = frame,
            actions       = ['emotion'],
            enforce_detection = False,
            silent        = True,
        )

        # DeepFace returns a list
        result = results[0] if isinstance(results, list) else results

        raw_emotions  = result.get('emotion', {})
        dominant_raw  = result.get('dominant_emotion', 'neutral')
        region        = result.get('region', {})

        # Normalise scores to 0-1 and remap keys
       # Normalise scores to 0-1 and remap keys — cast to Python float for JSON
        total = sum(raw_emotions.values()) or 1
        expressions = {
            DEEPFACE_EMOTION_MAP.get(k, k): round(float(v) / float(total), 4)
            for k, v in raw_emotions.items()
            if k in DEEPFACE_EMOTION_MAP
        }

        dominant = DEEPFACE_EMOTION_MAP.get(dominant_raw, 'neutral')

        return JsonResponse({
            'dominant':    dominant,
            'expressions': expressions,
            'region': {
                'x': int(region.get('x', 0)),
                'y': int(region.get('y', 0)),
                'w': int(region.get('w', 0)),
                'h': int(region.get('h', 0)),
            },
        })

    except Exception:
        logger.error(traceback.format_exc())
        return JsonResponse({'error': 'analysis_failed'}, status=500)
