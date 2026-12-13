from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.deps import ROLE_LABELS, ROLE_PERMISSIONS, require_roles
from app.core.security import hash_password
from app.db.database import get_db
from app.db.models import User
from app.schemas.schemas import UserCreate, UserResponse, UserUpdate

router = APIRouter(prefix="/users", tags=["Usuarios y Roles (RF-10)"])


@router.get("/roles-matrix")
def get_roles_matrix(current_user: User = Depends(require_roles(["admin", "analista", "tecnico", "consulta"]))):
    return {
        "roles": [
            {"code": code, "label": ROLE_LABELS[code], "permissions": ROLE_PERMISSIONS[code]}
            for code in ("admin", "tecnico", "analista", "consulta")
        ]
    }


@router.get("", response_model=List[UserResponse])
def list_users(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin"])),
):
    return db.query(User).order_by(User.id.asc()).all()


@router.post("", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def create_user(
    payload: UserCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin"])),
):
    exists = (
        db.query(User)
        .filter(or_(User.email == payload.email, User.username == payload.username))
        .first()
    )
    if exists:
        raise HTTPException(status_code=409, detail="Ya existe un usuario con ese correo o nombre de usuario.")
    user = User(
        full_name=payload.full_name.strip(),
        email=payload.email.strip().lower(),
        username=payload.username.strip().lower(),
        password_hash=hash_password(payload.password),
        role=payload.role,
        is_active=payload.is_active,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.put("/{user_id}", response_model=UserResponse)
def update_user(
    user_id: int,
    payload: UserUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin"])),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Usuario no encontrado.")

    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
    if payload.email is not None:
        dup = db.query(User).filter(User.email == payload.email.lower(), User.id != user_id).first()
        if dup:
            raise HTTPException(status_code=409, detail="El correo ya pertenece a otro usuario.")
        user.email = payload.email.lower()
    if payload.role is not None:
        if user.id == current_user.id and payload.role != "admin":
            raise HTTPException(status_code=400, detail="No puedes quitarte el rol de administrador a ti mismo.")
        user.role = payload.role
    if payload.is_active is not None:
        if user.id == current_user.id and not payload.is_active:
            raise HTTPException(status_code=400, detail="No puedes desactivar tu propia cuenta.")
        user.is_active = payload.is_active
    if payload.password:
        user.password_hash = hash_password(payload.password)

    db.commit()
    db.refresh(user)
    return user


@router.delete("/{user_id}")
def delete_user(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin"])),
):
    if user_id == current_user.id:
        raise HTTPException(status_code=400, detail="No puedes eliminar tu propia cuenta.")
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Usuario no encontrado.")
    db.delete(user)
    db.commit()
    return {"message": f"Usuario '{user.username}' eliminado correctamente."}
