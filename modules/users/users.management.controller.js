const { ObjectId } = require('mongodb');
const { getCollections, getMongoClient } = require('../../config/connectMongodb');
const { applyMealDefaultPreference } = require('./meal-default.utils');
const {
  ProfileValidationError,
  resolveMealSummaryEmailPreferences
} = require('./emailPreferences.utils');

const VALID_ROLES = ['admin', 'manager', 'member', 'moderator', 'staff', 'super_admin'];

const createUser = async (req, res) => {
  try {
    const { name, building, room, email, mobile, designation, bank, department } = req.body;

    if (!name || !mobile || !email) {
      return res.status(400).json({ error: 'name, mobile, email are required' });
    }

    const { users } = await getCollections();
    const existingUser = await users.findOne({ email });

    if (existingUser) {
      return res.status(400).json({ error: 'User with this email already exists' });
    }

    const newUser = {
      name, building, room, email, mobile, bank,
      designation: designation || '',
      department: department || '',
      role: 'member',
      isActive: true,
      mealSummaryEmail: '',
      mealSummaryEmailOptIn: false,
      fixedDeposit: 0,
      mosqueFee: 0,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const result = await users.insertOne(newUser);

    return res.status(201).json({
      message: 'User created successfully',
      userId: result.insertedId,
      user: { ...newUser, _id: result.insertedId }
    });

  } catch (error) {
    console.error('Error creating user:', error);
    return res.status(500).json({ error: 'Failed to create user' });
  }
};

const getUserProfile = async (req, res) => {
  try {
    const email = req.user?.email;

    const { users } = await getCollections();
    const user = await users.findOne({ email });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    return res.status(200).json({
      user: {
        ...user,
        mealSummaryEmail: user.mealSummaryEmail || '',
        mealSummaryEmailOptIn: user.mealSummaryEmailOptIn === true
      }
    });

  } catch (error) {
    console.error('Error fetching user profile:', error);
    return res.status(500).json({ error: 'Failed to fetch user profile' });
  }
};

const updateUserProfile = async (req, res) => {
  try {
    const email = req.user?.email;
    const input = req.body || {};
    const { name, building, room, mobile, designation, department } = input;

    const { users } = await getCollections();
    const currentUser = await users.findOne({ email });

    if (!currentUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    let emailPreferences;
    try {
      emailPreferences = resolveMealSummaryEmailPreferences(currentUser, input);
    } catch (error) {
      if (error instanceof ProfileValidationError) {
        return res.status(400).json({ error: error.message });
      }
      throw error;
    }

    const updateData = { ...emailPreferences, updatedAt: new Date() };

    if (name) updateData.name = name;
    if (building) updateData.building = building;
    if (room) updateData.room = room;
    if (mobile) updateData.mobile = mobile;
    if (designation !== undefined) updateData.designation = designation;
    if (department !== undefined) updateData.department = department;

    const result = await users.findOneAndUpdate(
      { email },
      { $set: updateData },
      { returnDocument: 'after' }
    );

    if (!result) {
      return res.status(404).json({ error: 'User not found' });
    }

    return res.status(200).json({ message: 'Profile updated successfully', user: result });

  } catch (error) {
    console.error('Error updating user profile:', error);
    return res.status(500).json({ error: 'Failed to update profile' });
  }
};

const updateMealDefault = async (req, res) => {
  try {
    const { mealDefault } = req.body;

    if (typeof mealDefault !== 'boolean') {
      return res.status(400).json({ error: 'mealDefault must be a boolean' });
    }

    const collections = await getCollections();
    const client = await getMongoClient();
    const session = client.startSession();
    let result;

    try {
      await session.withTransaction(async () => {
        result = await applyMealDefaultPreference({
          user: req.user,
          mealDefault,
          ...collections,
          session
        });
      });
    } finally {
      await session.endSession();
    }

    if (!result?.user) {
      return res.status(404).json({ error: 'User not found' });
    }

    return res.status(200).json({
      message: 'Meal default updated successfully',
      user: result.user,
      registeredCount: result.registeredCount
    });

  } catch (error) {
    console.error('Error updating meal default:', error);
    return res.status(500).json({ error: 'Failed to update meal default' });
  }
};

const updateUserRole = async (req, res) => {
  try {
    const { userId } = req.params;
    const { role } = req.body;
    const currentUserRole = req.user?.role;

    if (!['admin', 'manager', 'super_admin'].includes(currentUserRole)) {
      return res.status(403).json({ error: 'Only admins, managers, and super admins can update user roles' });
    }

    if (!ObjectId.isValid(userId)) {
      return res.status(400).json({ error: 'Invalid user ID' });
    }

    if (!role || !VALID_ROLES.includes(role)) {
      return res.status(400).json({ error: `role must be one of: ${VALID_ROLES.join(', ')}` });
    }

    const { users } = await getCollections();
    const result = await users.findOneAndUpdate(
      { _id: new ObjectId(userId) },
      { $set: { role, updatedAt: new Date() } },
      { returnDocument: 'after' }
    );

    if (!result) {
      return res.status(404).json({ error: 'User not found' });
    }

    return res.status(200).json({ message: 'User role updated successfully', user: result });

  } catch (error) {
    console.error('Error updating user role:', error);
    return res.status(500).json({ error: 'Failed to update user role' });
  }
};

const updateFixedDeposit = async (req, res) => {
  try {
    const { userId } = req.params;
    const { fixedDeposit } = req.body;
    const currentUserRole = req.user?.role;

    if (!ObjectId.isValid(userId)) {
      return res.status(400).json({ error: 'Invalid user ID' });
    }

    if (currentUserRole !== 'admin' && currentUserRole !== 'super_admin') {
      return res.status(403).json({ error: 'You are not authorized' });
    }

    const { users } = await getCollections();
    const result = await users.findOneAndUpdate(
      { _id: new ObjectId(userId) },
      { $set: { fixedDeposit, updatedAt: new Date() } },
      { returnDocument: 'after' }
    );

    if (!result) {
      return res.status(404).json({ error: 'User not found' });
    }

    return res.status(200).json({ message: 'Fixed Deposit Amount updated successfully', user: result });

  } catch (error) {
    console.error('Error updating fixed deposit amount:', error);
    return res.status(500).json({ error: 'Failed to update fixed deposit amount' });
  }
};

const updateMosqueFee = async (req, res) => {
  try {
    const { userId } = req.params;
    const { mosqueFee } = req.body;
    const currentUserRole = req.user?.role;

    if (!ObjectId.isValid(userId)) {
      return res.status(400).json({ error: 'Invalid user ID' });
    }

    if (currentUserRole !== 'admin' && currentUserRole !== 'super_admin') {
      return res.status(403).json({ error: 'You are not authorized' });
    }

    const { users } = await getCollections();
    const result = await users.findOneAndUpdate(
      { _id: new ObjectId(userId) },
      { $set: { mosqueFee, updatedAt: new Date() } },
      { returnDocument: 'after' }
    );

    if (!result) {
      return res.status(404).json({ error: 'User not found' });
    }

    return res.status(200).json({ message: 'Mosque Fee updated successfully', user: result });

  } catch (error) {
    console.error('Error updating mosque fee:', error);
    return res.status(500).json({ error: 'Failed to update mosque fee' });
  }
};

const deactivateUser = async (req, res) => {
  try {
    const { userId } = req.params;
    const currentUser = req.user;

    if (!ObjectId.isValid(userId)) {
      return res.status(400).json({ error: 'Invalid user ID' });
    }

    if (!currentUser || (currentUser.role !== 'admin' && currentUser.role !== 'super_admin')) {
      return res.status(403).json({ error: 'You are not authorized' });
    }

    if (currentUser._id.toString() === userId) {
      return res.status(400).json({ error: 'You cannot deactivate your own account' });
    }

    const { users } = await getCollections();
    const result = await users.findOneAndUpdate(
      { _id: new ObjectId(userId), isActive: { $ne: false } },
      { $set: { isActive: false, updatedAt: new Date() } },
      { returnDocument: 'after' }
    );

    if (!result) {
      return res.status(404).json({ error: 'Active user not found' });
    }

    return res.status(200).json({ message: 'User deactivated successfully', user: result });

  } catch (error) {
    console.error('Error deactivating user:', error);
    return res.status(500).json({ error: 'Failed to deactivate user' });
  }
};

const reactivateUser = async (req, res) => {
  try {
    const { userId } = req.params;
    const currentUserRole = req.user?.role;

    if (!ObjectId.isValid(userId)) {
      return res.status(400).json({ error: 'Invalid user ID' });
    }

    if (currentUserRole !== 'admin' && currentUserRole !== 'super_admin') {
      return res.status(403).json({ error: 'You are not authorized' });
    }

    const { users } = await getCollections();
    const result = await users.findOneAndUpdate(
      { _id: new ObjectId(userId), isActive: false },
      { $set: { isActive: true, updatedAt: new Date() } },
      { returnDocument: 'after' }
    );

    if (!result) {
      return res.status(404).json({ error: 'Inactive user not found' });
    }

    return res.status(200).json({ message: 'User reactivated successfully', user: result });

  } catch (error) {
    console.error('Error reactivating user:', error);
    return res.status(500).json({ error: 'Failed to reactivate user' });
  }
};

const getAllUsers = async (req, res) => {
  try {
    const { role, department, includeInactive } = req.query;
    const query = {};

    if (role && VALID_ROLES.includes(role)) query.role = role;
    if (department) query.department = department;
    if (includeInactive !== 'true') query.isActive = { $ne: false };

    const { users } = await getCollections();
    const allUsers = await users.find(query).sort({ room: 1 }).toArray();
    let totalFixedDeposit = 0
    allUsers.forEach(user => {
      totalFixedDeposit += user.fixedDeposit
    });

    return res.status(200).json({ count: allUsers.length, users: allUsers, totalFixedDeposit });

  } catch (error) {
    console.error('Error fetching all users:', error);
    return res.status(500).json({ error: 'Failed to fetch users' });
  }
};

const getUserRole = async (req, res) => {
  try {
    const { email } = req.params;

    if (!email) {
      return res.status(400).json({ message: 'Email is required' });
    }

    const { users } = await getCollections();
    const user = await users.findOne({ email, isActive: { $ne: false } });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    return res.status(200).json({ role: user.role });

  } catch (error) {
    console.error('Error fetching user role:', error);
    return res.status(500).json({ message: 'Server error' });
  }
};

const checkUserWithEmail = async (req, res) => {
  const { email } = req.params
  if (!email) {
    return res.status(400).json({ message: 'Email is required' });
  }

  const { users } = await getCollections();
  const user = await users.findOne({ email, isActive: { $ne: false } });
  if (!user) {
    return res.status(200).json({ doesExist: false });
  }
  return res.status(200).json({ doesExist: true });
}

module.exports = {
  createUser,
  getUserProfile,
  updateUserProfile,
  updateMealDefault,
  updateUserRole,
  updateFixedDeposit,
  updateMosqueFee,
  deactivateUser,
  reactivateUser,
  getAllUsers,
  getUserRole,
  checkUserWithEmail
};
