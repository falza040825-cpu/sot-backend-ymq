import * as optionService from '../services/optionService.js';
import { sendSuccess } from '../utils/response.js';

export async function getOptions(_req, res, next) {
  try {
    const data = await optionService.getWorkspaceOptions();
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Opsi workspace berhasil dimuat.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function createPlatformOption(req, res, next) {
  try {
    const { option_label } = req.body;
    const data = await optionService.addPlatform(option_label);
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Opsi platform baru berhasil ditambahkan.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function createCategoryOption(req, res, next) {
  try {
    const { option_label } = req.body;
    const data = await optionService.addCategory(option_label);
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Opsi kategori baru berhasil ditambahkan.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function createRosterOption(req, res, next) {
  try {
    const { role_key, option_label } = req.body;
    const data = await optionService.addRosterPerson(role_key, option_label);
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Personel roster baru berhasil ditambahkan.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

