# Local FaceID models

No portraits, enrolled faces or captured frames are included in this repository.
Public OpenCV YuNet/SFace weights are downloaded explicitly, once, with:

```powershell
python manage.py prepare_face_models
```

The command verifies upstream SHA256 checksums and keeps the model licenses.
Weights are ignored by Git. Source: https://github.com/opencv/opencv_zoo
