import { addStudent, editStudent, getStudent, getStudents, permanentlyRemoveStudent } from '../services/students.service.js';
import { success } from '../utils/http.js';

export async function listStudentsController(req, res, next) {
  try {
    const result = await getStudents(req.query, req.auth);
    return success(res, req, 'Daftar siswa', { items: result.items }, 200, result.meta);
  } catch (error) { return next(error); }
}

export async function getStudentController(req, res, next) {
  try { return success(res, req, 'Data siswa', await getStudent(req.params.studentId, req.auth)); }
  catch (error) { return next(error); }
}

export async function createStudentController(req, res, next) {
  try { return success(res, req, 'Siswa berhasil dibuat', await addStudent(req.body, req.auth.userId), 201); }
  catch (error) { return next(error); }
}

export async function updateStudentController(req, res, next) {
  try { return success(res, req, 'Data siswa berhasil diperbarui', await editStudent(req.params.studentId, req.body, req.auth.userId)); }
  catch (error) { return next(error); }
}

export async function permanentlyDeleteStudentController(req, res, next) {
  try {
    return success(res, req, 'Siswa berhasil dihapus permanen', await permanentlyRemoveStudent(req.params.studentId, req.auth.userId));
  } catch (error) { return next(error); }
}

export async function deactivateStudentController(req, res, next) {
  try { return success(res, req, 'Siswa berhasil dinonaktifkan', await editStudent(req.params.studentId, { studentStatus: 'inactive' }, req.auth.userId)); }
  catch (error) { return next(error); }
}
