import * as chatService from '../services/chatService.js';
import { sendSuccess } from '../utils/response.js';

export async function listRooms(req, res, next) {
  try {
    const data = await chatService.listRooms(req.user);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Daftar ruang diskusi tim berhasil dimuat.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function createGroup(req, res, next) {
  try {
    const { room_name, room_description, member_emails } = req.body;
    const data = await chatService.createGroup(
      { room_name, room_description, member_emails },
      req.user,
    );

    return sendSuccess(res, {
      statusCode: 201,
      message: 'Grup diskusi baru berhasil dibuat.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function openOrCreateDm(req, res, next) {
  try {
    const { partner_email } = req.body;
    const data = await chatService.openOrCreateDm(partner_email, req.user);

    return sendSuccess(res, {
      statusCode: data.created ? 201 : 200,
      message: data.created
        ? 'Ruang pesan langsung (DM) baru berhasil dibuat.'
        : 'Ruang pesan langsung (DM) berhasil dibuka.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getRoomMessages(req, res, next) {
  try {
    const { roomId } = req.params;
    const data = await chatService.getRoomMessages(roomId, req.user);

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Riwayat pesan berhasil dimuat.',
      data,
      meta: { count: data.messages.length },
    });
  } catch (error) {
    return next(error);
  }
}

export async function sendMessage(req, res, next) {
  try {
    const { roomId } = req.params;
    const { body_text } = req.body;
    const data = await chatService.sendMessage(roomId, body_text, req.user);

    return sendSuccess(res, {
      statusCode: 201,
      message: 'Pesan berhasil dikirim.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function markRoomRead(req, res, next) {
  try {
    const { roomId } = req.params;
    const data = await chatService.markRoomRead(roomId, req.user);

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Pesan pada ruang diskusi ditandai telah dibaca.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

