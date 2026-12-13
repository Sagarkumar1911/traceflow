// Single place to load every model, so they are all registered with Mongoose.
module.exports = {
  User: require('./User'),
  Item: require('./Item'),
  Recipe: require('./Recipe'),
  Lot: require('./Lot'),
  Movement: require('./Movement'),
  Counter: require('./Counter'),
};
